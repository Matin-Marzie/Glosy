#!/usr/bin/env python3
"""
Periodic local job that does the NLP work reels-service can't afford to do
in-process (512MB host - see reel_creation_service.py's comment at the
sentence-loop). For every sentence that's used in a dialogue, has a
lemmatizer available for its language (en/el/fa - see lemmatizer.py), and
has no sentence_tokens rows yet, this:

  1. Lemmatizes the sentence text locally (spaCy/Stanza/hazm - heavy, so
     this only ever runs on a machine with RAM to spare).
  2. Inserts a sentence_tokens row for each lemma that matches an existing
     dictionary word (same match rule reel_creation_service.py used to
     apply per-request: diacritic-stripped, case-insensitive written_form
     comparison; no match -> skipped, never auto-creates a word). Links set
     by hand in the app are in dialogue_tokens: this never changes them, and
     they go before the ones made here.
  3. Refreshes dialogues.sentences_json for the dialogue (i.e. the reel)
     that owns a newly-tokenized sentence, plus any dialogue whose
     sentences_json is still NULL (covers dialogues created by the
     reel-creation scripts, which never populate it at all) - reels-service reads only this cached column, never the raw
     tables, so nothing shows up in the API until it's refreshed here.

Only dialogues with something new are written: a sentence where no word is in
the dictionary is tried again on every run, since the word may have been added
since, but as long as nothing matches its dialogue isn't touched. Sentences
without letters ("...", "-") are skipped.

Work is committed one dialogue (reel) at a time: each dialogue gets its own
transaction covering both its sentence_tokens inserts and its
sentences_json refresh, committed before moving to the next dialogue. This
means a run that dies partway (or a lemmatizer crash on one sentence) keeps
whatever earlier reels it already finished, instead of losing the whole
batch's work; a re-run just picks up where it left off, same as before.

Idempotent: a sentence with existing tokens is skipped, and a dialogue with
already-current sentences_json and no newly-tokenized sentences is left
untouched. Safe to run repeatedly, e.g. on a cron.

Usage:
    python backfill_tokens.py

Requires: the NLP packages in requirements.txt (spacy/stanza/hazm), plus
their one-time model downloads - see this directory's requirements.txt.
Config: copy scripts/.env.example to scripts/.env and fill in the DB values
(same file the other scripts/reels/*.py scripts use).
"""
import traceback

import psycopg2
from psycopg2.extras import Json

from lemmatizer import lemmatize
from db_config import load_config

# Same char range as lemmatizer.py's strip_diacritics - undoes it on the
# words side so e.g. "خواستن" (lemma) matches "خواستَن" (dictionary entry,
# stored with harakat).
_STRIP_DIACRITICS_SQL = r"[ً-ْٰ]"

# Every untokenized sentence, once for each dialogue (reel) that uses it.
_CANDIDATE_SENTENCES_SQL = """
    SELECT ds.dialogue_id, s.id, s.language_id, l.code, s.text
    FROM dialogue_sentences ds
    JOIN sentences s ON s.id = ds.sentence_id
    JOIN languages l ON l.id = s.language_id
    WHERE l.code IN ('en', 'el', 'fa')
      AND NOT EXISTS (SELECT 1 FROM sentence_tokens st WHERE st.sentence_id = s.id)
    GROUP BY ds.dialogue_id, s.id, s.language_id, l.code, s.text
    ORDER BY ds.dialogue_id, min(ds.position)
"""

_MATCH_WORD_SQL = f"""
    SELECT id FROM words
    WHERE language_id = %s
      AND lower(regexp_replace(written_form, '{_STRIP_DIACRITICS_SQL}', '', 'g')) = %s
    ORDER BY id
    LIMIT 1
"""

# Same, but ignoring semi-spaces: hazm writes "یک‌شنبه", the dictionary "یکشنبه".
_MATCH_WORD_IGNORING_SEMI_SPACES_SQL = f"""
    SELECT id FROM words
    WHERE language_id = %s
      AND replace(lower(regexp_replace(written_form, '{_STRIP_DIACRITICS_SQL}', '', 'g')), U&'\\200C', '')
          = replace(%s, U&'\\200C', '')
    ORDER BY id
    LIMIT 1
"""

# hazm leaves "دو شنبه" and "چهار شنبه" as two words, unlike the other weekdays.
_FARSI_WEEKDAY_NUMBERS = {"یک", "دو", "سه", "چهار", "پنج"}

# Letters match on their exact spelling, harakat included. An entry can list
# several forms separated by spaces, e.g. "اُ ُ".
_MATCH_LETTER_SQL = """
    SELECT id FROM words
    WHERE language_id = %s
      AND part_of_speech = 'letter'
      AND %s = ANY(string_to_array(written_form, ' '))
    ORDER BY id
    LIMIT 1
"""

# Two-word Farsi verbs, e.g. "آتَش زَدَن". Some entries join the two parts with
# a semi-space instead of a space ("مِسواک‌زَدَن"), so both are accepted.
_MATCH_COMPOUND_VERB_SQL = f"""
    SELECT id FROM words
    WHERE language_id = %s
      AND part_of_speech LIKE 'verb%%'
      AND replace(regexp_replace(written_form, '{_STRIP_DIACRITICS_SQL}', '', 'g'), U&'\\200C', ' ') = %s
    ORDER BY id
    LIMIT 1
"""

# Ported from reel_creation_service.py's _DIALOGUE_SENTENCES_JSON_SQL - kept
# in lockstep with it (same jsonb_build_object keys, same COALESCEs) since
# reel_service.py parses this shape directly via model_validate.
_DIALOGUE_SENTENCES_JSON_SQL = """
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
    WHERE ds.dialogue_id = %s
"""


def get_work(cur):
    """Returns ({dialogue_id: [candidate sentence, ...]}, uncached dialogue
    ids). A dialogue whose sentences_json was never filled in is included even
    if it has no candidates."""
    cur.execute("SELECT id FROM dialogues WHERE sentences_json IS NULL ORDER BY id")
    uncached = {row[0] for row in cur.fetchall()}
    work = {dialogue_id: [] for dialogue_id in uncached}

    cur.execute(_CANDIDATE_SENTENCES_SQL)
    for dialogue_id, *sentence in cur.fetchall():
        if any(char.isalpha() for char in sentence[-1]):
            work.setdefault(dialogue_id, []).append(tuple(sentence))
    return work, uncached


def match_words(cur, language_id, language_code, lemma_tokens):
    """Returns (lemma_tokens, word_ids): the matching dictionary word id, or
    None, for each lemma token. A token that isn't in the dictionary but looks
    like a command ("بخور") is replaced by its verb, and one that is still not found is tried
    without its spoken ending ("مردا" -> "مرد"). Two-word verbs and
    weekdays ("دو شنبه") are looked up as a pair; if the pair is in the
    dictionary, both tokens link to it."""
    lemma_tokens = list(lemma_tokens)
    word_ids = []
    for i, lemma_token in enumerate(lemma_tokens):
        match_sql = _MATCH_LETTER_SQL if lemma_token.part_of_speech == "letter" else _MATCH_WORD_SQL
        cur.execute(match_sql, (language_id, lemma_token.lemma))
        row = cur.fetchone()
        if row is None and language_code == "fa" and lemma_token.part_of_speech != "letter":
            cur.execute(_MATCH_WORD_IGNORING_SEMI_SPACES_SQL, (language_id, lemma_token.lemma))
            row = cur.fetchone()
        if row is None and lemma_token.command_verb:
            lemma_tokens[i] = lemma_token._replace(
                lemma=lemma_token.command_verb, part_of_speech="verb", expanded=None)
            cur.execute(_MATCH_WORD_SQL, (language_id, lemma_token.command_verb))
            row = cur.fetchone()
        if row is None and lemma_token.without_ending:
            cur.execute(_MATCH_WORD_SQL, (language_id, lemma_token.without_ending))
            row = cur.fetchone()
            if row:
                lemma_tokens[i] = lemma_token._replace(lemma=lemma_token.without_ending, expanded=None)
        word_ids.append(row[0] if row else None)

    if language_code == "fa":
        for i, (first, second) in enumerate(zip(lemma_tokens, lemma_tokens[1:])):
            if second.lemma == "شنبه" and first.lemma in _FARSI_WEEKDAY_NUMBERS:
                cur.execute(_MATCH_WORD_IGNORING_SEMI_SPACES_SQL, (language_id, first.lemma + second.lemma))
            elif second.part_of_speech == "verb" and first.part_of_speech is None:
                cur.execute(_MATCH_COMPOUND_VERB_SQL, (language_id, f"{first.lemma} {second.lemma}"))
            else:
                continue
            row = cur.fetchone()
            if row:
                word_ids[i] = word_ids[i + 1] = row[0]

    return lemma_tokens, word_ids


def links_by_position(lemma_tokens, word_ids):
    """{position: (lemma_token, word_id)} for every matched token, numbered
    the way the app numbers words. The app opens one link per word, so the
    first match wins when one app word holds several tokens."""
    links = {}
    for index, (lemma_token, word_id) in enumerate(zip(lemma_tokens, word_ids), start=1):
        if word_id is None:
            continue
        positions = (index,) if lemma_token.positions is None else lemma_token.positions
        for position in positions:
            links.setdefault(position, (lemma_token, word_id))
    return links


def find_links(cur, sentence):
    """The links_by_position of one candidate sentence."""
    _, language_id, language_code, text = sentence
    lemma_tokens = lemmatize(text, language_code)
    if not lemma_tokens:
        return {}
    return links_by_position(*match_words(cur, language_id, language_code, lemma_tokens))


def refresh_dialogue_sentences_json(cur, dialogue_id, expansions_by_sentence):
    """Rebuilds the dialogue's cache. expansions_by_sentence is
    {sentence_id: {position: (word_id, "کتاب من")}} for newly linked possessives (see
    lemmatizer.py's _detect_possessive_expansion). They are display-only and
    stored nowhere but in this cache, so those of the other sentences are
    carried over from the old one. So are the app's suggestions (words matched
    by their spelling), for the words that still have no link."""
    cur.execute("SELECT sentences_json FROM dialogues WHERE id = %s", (dialogue_id,))
    old_sentences = cur.fetchone()[0] or []
    old_expansions = {
        (sentence["id"], token["position"], token["word"]["id"]): token["expanded"]
        for sentence in old_sentences
        for token in sentence["tokens"]
        if token.get("expanded")
    }
    old_suggestions = {
        sentence["id"]: [token for token in sentence["tokens"] if token.get("suggested")]
        for sentence in old_sentences
    }

    cur.execute(_DIALOGUE_SENTENCES_JSON_SQL, (dialogue_id,))
    sentences_json = cur.fetchone()[0]
    for sentence in sentences_json:
        new_expansions = expansions_by_sentence.get(sentence["id"], {})
        for token in sentence["tokens"]:
            if token["expanded"] is not None:
                continue  # written or removed by the creator
            word_id = token["word"]["id"]
            # Not for a word that was linked to something else by hand
            new_word_id, expanded = new_expansions.get(token["position"], (None, None))
            if new_word_id != word_id:
                expanded = old_expansions.get((sentence["id"], token["position"], word_id))
            if expanded:
                token["expanded"] = expanded

        taken = {token["position"] for token in sentence["tokens"]} | set(sentence["unlinked_positions"])
        sentence["tokens"] += [t for t in old_suggestions.get(sentence["id"], []) if t["position"] not in taken]
        sentence["tokens"].sort(key=lambda token: token["position"])

    cur.execute(
        "UPDATE dialogues SET sentences_json = %s WHERE id = %s",
        (Json(sentences_json), dialogue_id),
    )


def process_dialogue(conn, dialogue_id, sentences, is_uncached, links_by_sentence, saved):
    """Links the sentences of one dialogue (reel) and refreshes its cache, in
    its own transaction. Returns the number of links added, or None if there
    was nothing to write.

    links_by_sentence and saved are shared by the whole run, because reels can
    share a sentence: it is lemmatized and inserted once, but every reel that
    uses it is refreshed."""
    with conn.cursor() as cur:
        for sentence in sentences:
            if sentence[0] not in links_by_sentence:
                links_by_sentence[sentence[0]] = find_links(cur, sentence)

        linked_ids = [sentence[0] for sentence in sentences if links_by_sentence[sentence[0]]]
        if not linked_ids and not is_uncached:
            return None

        rows = [
            (sentence_id, word_id, position, lemma_token.part_of_speech)
            for sentence_id in linked_ids if sentence_id not in saved
            for position, (lemma_token, word_id) in links_by_sentence[sentence_id].items()
        ]
        cur.executemany(
            """
            INSERT INTO sentence_tokens (sentence_id, word_id, position, part_of_speech)
            VALUES (%s, %s, %s, %s)
            """,
            rows,
        )
        refresh_dialogue_sentences_json(cur, dialogue_id, {
            sentence_id: {
                position: (word_id, lemma_token.expanded)
                for position, (lemma_token, word_id) in links_by_sentence[sentence_id].items()
                if lemma_token.expanded
            }
            for sentence_id in linked_ids
        })
    conn.commit()
    saved.update(linked_ids)
    return len(rows)


def run(conn):
    with conn.cursor() as cur:
        work, uncached = get_work(cur)
    conn.rollback()

    links_by_sentence = {}
    saved = set()
    updated = 0
    failed = 0
    for dialogue_id, sentences in work.items():
        try:
            link_count = process_dialogue(
                conn, dialogue_id, sentences, dialogue_id in uncached, links_by_sentence, saved)
        except Exception:
            conn.rollback()
            failed += 1
            print(f"Dialogue {dialogue_id} FAILED, nothing saved for it:")
            traceback.print_exc()
            continue
        if link_count is None:
            continue
        updated += 1
        print(f"Dialogue {dialogue_id} updated, {link_count} link(s) added")
        for sentence_id, _, _, text in sentences:
            if links_by_sentence[sentence_id]:
                print(f"  {text}")

    without_links = {
        sentence[0]: sentence[-1]
        for sentences in work.values() for sentence in sentences
        if links_by_sentence.get(sentence[0]) == {}
    }
    if without_links:
        print(f"{len(without_links)} sentence(s) have no word in the dictionary: " + " | ".join(without_links.values()))
    print(f"Done: {updated} dialogue(s) updated, {failed} failed")


def main():
    config = load_config()

    conn = psycopg2.connect(
        host=config["DB_HOST"], port=config["DB_PORT"], dbname=config["DB_NAME"],
        user=config["DB_USER"], password=config["DB_PASSWORD"],
    )
    try:
        run(conn)
    finally:
        conn.close()


if __name__ == "__main__":
    main()
