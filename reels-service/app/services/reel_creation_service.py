from typing import Dict, List, Optional, Set, Tuple

from sqlalchemy import delete, func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.dialogue import Dialogue, DialogueSentence, DialogueToken
from app.models.reel import Reel
from app.models.sentence import Sentence, SentenceTranslation
from app.models.word import Word
from app.schemas.reel_creation import SubtitleLineIn, TokenIn

# Builds the entire sentence list for a dialogue - text, every available
# translation across all languages (not just one - the client picks the
# one matching the viewer's native language), and tokens/words - as one
# JSONB array, for caching onto dialogues.sentences_json at creation time.
# jsonb_build_object's keys are named to match
# SentenceResponse/SentenceTranslationResponse/TokenResponse/WordResponse
# exactly, so reel_service.py parses the cached array directly via
# model_validate with no manual mapping.
_DIALOGUE_SENTENCES_JSON_SQL = text("""
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'position', ds.position,
        'start_time_ms', ds.start_time_ms,
        'end_time_ms', ds.end_time_ms,
        'text', s.text,
        'normalized_text', s.normalized_text,
        'translations', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('language_code', tl.code, 'text', st.text))
          FROM sentence_translations str
          JOIN sentences st ON st.id = str.translation_sentence_id
          JOIN languages tl ON tl.id = st.language_id
          WHERE str.sentence_id = s.id
        ), '[]'::jsonb),
        'unlinked_positions', COALESCE((
          SELECT jsonb_agg(dt.position ORDER BY dt.position)
          FROM dialogue_tokens dt
          WHERE dt.dialogue_id = ds.dialogue_id AND dt.sentence_id = s.id AND dt.word_id IS NULL
        ), '[]'::jsonb),
        'unlinked_expanded', COALESCE((
          SELECT jsonb_object_agg(dt.position, dt.expanded)
          FROM dialogue_tokens dt
          WHERE dt.dialogue_id = ds.dialogue_id AND dt.sentence_id = s.id
            AND dt.word_id IS NULL AND dt.expanded <> ''
        ), '{}'::jsonb),
        'tokens', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', tok.id, 'position', tok.position, 'part_of_speech', tok.part_of_speech,
            'expanded', tok.expanded,
            'word', jsonb_build_object(
              'id', w.id, 'written_form', w.written_form, 'part_of_speech', w.part_of_speech,
              'article', w.article, 'audio_url', w.audio_url, 'image_url', w.image_url
            )
          ) ORDER BY tok.position)
          FROM (
            SELECT st.id, st.position, st.part_of_speech, st.word_id, NULL AS expanded
            FROM sentence_tokens st
            WHERE st.sentence_id = s.id AND NOT EXISTS (
              SELECT 1 FROM dialogue_tokens dt
              WHERE dt.dialogue_id = ds.dialogue_id AND dt.sentence_id = s.id AND dt.position = st.position
            )
            UNION ALL
            SELECT dt.id, dt.position, NULL, dt.word_id, dt.expanded
            FROM dialogue_tokens dt
            WHERE dt.dialogue_id = ds.dialogue_id AND dt.sentence_id = s.id
          ) tok JOIN words w ON w.id = tok.word_id
        ), '[]'::jsonb)
      ) ORDER BY ds.position
    ), '[]'::jsonb) AS sentences_json
    FROM dialogue_sentences ds
    JOIN sentences s ON s.id = ds.sentence_id
    WHERE ds.dialogue_id = :dialogue_id
""")


class ReelCreationService:
    """Port of backend/models/reelModel.js's createWithDialogue: one
    all-or-nothing transaction for dialogue + N sentences (subtitle
    language, reused when identical text already exists) + N
    dialogue_sentences (the ms-precise timing rows) + optional translation
    sentences/links + the reels row itself."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _find_or_create_sentence(self, language_id: int, text: str) -> int:
        existing = await self.db.execute(
            select(Sentence.id)
            .where(Sentence.language_id == language_id, Sentence.text == text)
            .limit(1)
        )
        sentence_id = existing.scalar_one_or_none()
        if sentence_id is not None:
            return sentence_id

        sentence = Sentence(language_id=language_id, text=text)
        self.db.add(sentence)
        await self.db.flush()
        return sentence.id

    # Two different lines can end up resolving to the identical
    # (sentence_id, translation_sentence_id) pair, so the link may already
    # exist - that's a no-op, not an error.
    async def _link_translation(self, sentence_id: int, translation_sentence_id: int) -> None:
        stmt = (
            pg_insert(SentenceTranslation)
            .values(sentence_id=sentence_id, translation_sentence_id=translation_sentence_id)
            .on_conflict_do_nothing(index_elements=["sentence_id", "translation_sentence_id"])
        )
        await self.db.execute(stmt)

    async def create_with_dialogue(
        self,
        created_by: int,
        url: str,
        thumbnail_url: Optional[str],
        title: Optional[str],
        language_id: int,
        duration: int,
        lines: List[SubtitleLineIn],
    ) -> Reel:
        try:
            links: Dict[Tuple[int, int], TokenIn] = {}
            suggestions: Dict[Tuple[int, int], int] = {}
            dialogue = Dialogue(language_id=language_id, sentences_json=[])
            self.db.add(dialogue)
            await self.db.flush()

            # `lines` order is authoritative for position (1-based) - any
            # client-supplied `position` is ignored so the
            # dialogue_sentences(dialogue_id, position) unique constraint can
            # never be violated by out-of-order/duplicate client input.
            for index, line in enumerate(lines):
                sentence_id = await self._find_or_create_sentence(language_id, line.text)

                self.db.add(
                    DialogueSentence(
                        dialogue_id=dialogue.id,
                        sentence_id=sentence_id,
                        position=index + 1,
                        start_time_ms=line.start_time_ms,
                        end_time_ms=line.end_time_ms,
                    )
                )

                for token in line.tokens:
                    links[(sentence_id, token.position)] = token
                for token in line.suggested_tokens:
                    suggestions[(sentence_id, token.position)] = token.word_id

                # Tokenizing (lemmatize + link sentence_tokens) doesn't happen
                # here - spaCy/Stanza/hazm are too heavy for this service's
                # 512MB host. scripts/reels/backfill_tokens.py does it
                # locally instead and refreshes sentences_json below's
                # 'tokens' arrays once it runs.
                for translation in line.translations:
                    translation_sentence_id = await self._find_or_create_sentence(
                        translation.translation_language_id, translation.text
                    )
                    await self._link_translation(sentence_id, translation_sentence_id)

            # Flush so the dialogue_sentences/sentence_translations rows just
            # added above are visible to the raw SQL aggregation below (this
            # session has autoflush disabled).
            await self.db.flush()
            await self._save_links(dialogue.id, {sentence_id for sentence_id, _ in links}, links)
            await self._refresh_sentences_json(dialogue, suggestions)

            reel = Reel(
                language_id=language_id,
                dialogue_id=dialogue.id,
                created_by=created_by,
                url=url,
                thumbnail_url=thumbnail_url,
                title=title,
                duration=duration,
            )
            self.db.add(reel)
            await self.db.commit()
        except Exception:
            await self.db.rollback()
            raise

        await self.db.refresh(reel)
        return reel

    async def words_exist(self, language_id: int, word_ids: Set[int]) -> bool:
        """Whether all these words are in the dictionary of this language."""
        if not word_ids:
            return True
        result = await self.db.execute(
            select(func.count(Word.id)).where(Word.id.in_(word_ids), Word.language_id == language_id)
        )
        return result.scalar() == len(word_ids)

    async def _save_links(
        self, dialogue_id: int, sentence_ids: Set[int], links: Dict[Tuple[int, int], TokenIn]
    ) -> None:
        """Saves the links changed by hand, and drops the ones of lines that
        are no longer in the dialogue."""
        await self.db.execute(
            delete(DialogueToken).where(
                DialogueToken.dialogue_id == dialogue_id, DialogueToken.sentence_id.not_in(sentence_ids)
            )
        )
        if not links:
            return
        stmt = pg_insert(DialogueToken).values([
            {"dialogue_id": dialogue_id, "sentence_id": sentence_id, "position": position,
             "word_id": token.word_id, "expanded": token.expanded}
            for (sentence_id, position), token in links.items()
        ])
        await self.db.execute(
            stmt.on_conflict_do_update(
                index_elements=["dialogue_id", "sentence_id", "position"],
                set_={
                    "word_id": stmt.excluded.word_id,
                    # None means not changed: only an empty text removes it
                    "expanded": func.coalesce(stmt.excluded.expanded, DialogueToken.expanded),
                },
            )
        )

    async def _refresh_sentences_json(
        self, dialogue: Dialogue, suggestions: Dict[Tuple[int, int], int]
    ) -> None:
        """Rebuilds the dialogue's cache. The full forms ("expanded") that
        scripts/reels/backfill_tokens.py adds are stored nowhere else, so
        they're carried over for the words that still have the same link,
        unless the creator wrote or removed the full form.

        `suggestions` ({(sentence id, position): word id}) are added for the
        words that have no link. They go nowhere but in this cache, so that
        backfill_tokens.py still sees the sentence as not linked yet."""
        expansions = {
            (sentence["id"], token["position"], token["word"]["id"]): token["expanded"]
            for sentence in dialogue.sentences_json or []
            for token in sentence["tokens"]
            if token.get("expanded")
        }
        result = await self.db.execute(_DIALOGUE_SENTENCES_JSON_SQL, {"dialogue_id": dialogue.id})
        sentences = result.scalar() or []
        for sentence in sentences:
            for token in sentence["tokens"]:
                if token["expanded"] is not None:
                    continue
                expanded = expansions.get((sentence["id"], token["position"], token["word"]["id"]))
                if expanded:
                    token["expanded"] = expanded

        result = await self.db.execute(
            select(Word.id, Word.written_form, Word.part_of_speech, Word.article, Word.audio_url, Word.image_url)
            .where(Word.id.in_(set(suggestions.values())), Word.language_id == dialogue.language_id)
        )
        words = {row.id: dict(row._mapping) for row in result}
        for sentence in sentences:
            taken = {token["position"] for token in sentence["tokens"]} | set(sentence["unlinked_positions"])
            for position in range(1, len(sentence["text"].split()) + 1):
                word = words.get(suggestions.get((sentence["id"], position)))
                if word and position not in taken:
                    sentence["tokens"].append(
                        {"id": 0, "position": position, "part_of_speech": None, "word": word, "suggested": True}
                    )
            sentence["tokens"].sort(key=lambda token: token["position"])
        dialogue.sentences_json = sentences

    async def replace_dialogue_lines(
        self,
        dialogue: Dialogue,
        lines: List[SubtitleLineIn],
    ) -> None:
        """Replaces every sentence/timing/translation on an existing
        dialogue in one transaction - powers PUT /reel/{id}/dialogue, which
        lets a creator edit their reel's subtitles after publish. Mirrors
        create_with_dialogue's insert loop; the only difference is clearing
        the dialogue's existing dialogue_sentences rows first. The
        underlying `sentences` rows themselves are left alone (text may
        still be reused elsewhere via _find_or_create_sentence) - only this
        dialogue's links to them are replaced."""
        try:
            # {(sentence id, position): link}: a repeated line shares a
            # single sentence, so its links are the same everywhere in the reel
            links: Dict[Tuple[int, int], TokenIn] = {}
            suggestions: Dict[Tuple[int, int], int] = {}
            sentence_ids: Set[int] = set()

            await self.db.execute(
                delete(DialogueSentence).where(DialogueSentence.dialogue_id == dialogue.id)
            )

            for index, line in enumerate(lines):
                sentence_id = await self._find_or_create_sentence(dialogue.language_id, line.text)

                self.db.add(
                    DialogueSentence(
                        dialogue_id=dialogue.id,
                        sentence_id=sentence_id,
                        position=index + 1,
                        start_time_ms=line.start_time_ms,
                        end_time_ms=line.end_time_ms,
                    )
                )

                sentence_ids.add(sentence_id)
                for token in line.tokens:
                    links[(sentence_id, token.position)] = token
                for token in line.suggested_tokens:
                    suggestions[(sentence_id, token.position)] = token.word_id

                for translation in line.translations:
                    translation_sentence_id = await self._find_or_create_sentence(
                        translation.translation_language_id, translation.text
                    )
                    await self._link_translation(sentence_id, translation_sentence_id)

            await self.db.flush()
            await self._save_links(dialogue.id, sentence_ids, links)
            await self._refresh_sentences_json(dialogue, suggestions)

            await self.db.commit()
        except Exception:
            await self.db.rollback()
            raise
