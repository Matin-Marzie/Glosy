import re
from typing import List, NamedTuple, Optional, Tuple

# sentence_tokens.part_of_speech is VARCHAR(10) - short, consistent codes
# regardless of which library/tagset produced them.
_UPOS_MAP = {
    "NOUN": "noun", "PROPN": "noun", "VERB": "verb", "AUX": "verb",
    "ADJ": "adjective", "ADV": "adverb", "ADP": "prep", "DET": "determiner",
    "PRON": "pronoun", "CCONJ": "conj", "SCONJ": "conj", "NUM": "num",
    "PART": "particle", "INTJ": "interj",
}

_SPACY_MODEL_BY_LANGUAGE = {
    "en": "en_core_web_sm",
}

# Stanza's UD-based upos tags use the same tagset as spaCy's, so one map
# covers both.
_STANZA_MODEL_BY_LANGUAGE = {
    "el": "el",
}

# spaCy splits contractions into multiple linguistic tokens (e.g. "I'm" ->
# "I" + "'m"), but every other position scheme in this codebase - the
# frontend's word-by-word rendering, hazm's word_tokenize, manually-entered
# tokens - treats one whitespace-separated surface word as one position.
# These are the clitics spaCy's own .lemma_ doesn't already resolve to a
# natural surface form (it gives "be" for both "'m" and "'re" - the
# correct form depends on which clitic it is, not just the lemma).
# Clitics not listed here ("'ll" -> "will", "'ve" -> "have", "'d" ->
# "would", "n't"/"not") are already correct straight from .lemma_.
_CLITIC_EXPANSIONS = {
    "'m": "am",
    "'re": "are",
    "'s": "is",
}

# Arabic/Persian harakat (tashkeel, U+064B-U+0652) plus superscript alef
# (U+0670) - lemmatizer output is always undiacritized, but
# words.written_form is stored with full diacritics (e.g. "آتَش"), so both
# sides must be stripped before comparing.
_DIACRITICS_RE = re.compile("[ً-ْٰ]")

# A bare alef, alone or carrying one short vowel (zebar/zir/pish).
_LONE_ALEF_RE = re.compile("\u0627[\u064e\u064f\u0650]?")

# A token that is one of these is the letter itself (see lemmatize).
_FARSI_LETTERS = frozenset("ءآابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی")

# Spoken forms hazm gets wrong: it reads "آتیش" as "آتی" + the suffix "ش", and
# doesn't reduce "چایی" to the dictionary's "چای". "انشالله" is in the
# dictionary as "ایشالا". Written with a semi-space, "دوست‌دارم" (I love) looks
# like "دوستدار" (fan).
_FARSI_SPOKEN_FORMS = {"آتیش": "آتش", "چایی": "چای", "انشالله": "ایشالا", "دوست‌دارم": "دوست داشتن"}

# Commands hazm gets wrong even in the formal plural: it doesn't know "بیایید",
# and takes "بروید" for a form of "رستن" (to grow).
_FARSI_IRREGULAR_COMMANDS = {
    "بیا": "آمدن", "بیاین": "آمدن", "بیایین": "آمدن", "بیایید": "آمدن",
    "برو": "رفتن", "برین": "رفتن", "بروید": "رفتن", "نرو": "رفتن", "نرین": "رفتن",
}


class LemmaToken(NamedTuple):
    lemma: str
    part_of_speech: Optional[str]
    # Farsi only - "مادر من" for "مادرم", when hazm safely reduced the
    # token to a root by stripping what looks like a possessive suffix.
    # Not used for dictionary matching (that's `lemma`) - stored as an
    # extra display-only field merged into dialogues.sentences_json.
    expanded: Optional[str] = None
    # Farsi only - which words of the sentence, split on spaces like the app
    # does and counted from 1, this token covers. None: same as its index.
    positions: Optional[Tuple[int, ...]] = None
    # Farsi only - the infinitive, if this looks like a command hazm didn't
    # recognise. For when `lemma` isn't in the dictionary.
    command_verb: Optional[str] = None
    # Farsi only - the word without a spoken ending ("مرد" for "مردا"). For
    # when nothing else is in the dictionary.
    without_ending: Optional[str] = None


def strip_diacritics(text: str) -> str:
    return _DIACRITICS_RE.sub("", text)


_spacy_models = {}


def _get_spacy_model(model_name: str):
    # Lazy + cached: the first sentence in a given language pays the model
    # load cost once per process; every one after reuses it.
    if model_name not in _spacy_models:
        import spacy
        _spacy_models[model_name] = spacy.load(model_name)
    return _spacy_models[model_name]


def _group_spacy_tokens_by_surface_word(doc) -> List[list]:
    """Merges a contraction's sub-tokens back into one group per
    whitespace-separated surface word. A token only merges into the
    previous group when there was no space before it AND it looks like a
    contraction continuation (starts with an apostrophe, or is "n't") -
    trailing punctuation with no space before it (e.g. "sea.") must NOT
    merge, so punctuation is dropped rather than merged."""
    groups: List[list] = []
    prev_had_trailing_space = True
    for tok in doc:
        if tok.is_space:
            prev_had_trailing_space = True
            continue
        if tok.is_punct:
            prev_had_trailing_space = bool(tok.whitespace_)
            continue

        # Real subtitle text commonly uses a curly apostrophe (’)
        # instead of a straight one (').
        is_contraction_continuation = tok.text[:1] in ("'", "’") or tok.text.lower().lstrip("’") == "n't"
        if groups and not prev_had_trailing_space and is_contraction_continuation:
            groups[-1].append(tok)
        else:
            groups.append([tok])
        prev_had_trailing_space = bool(tok.whitespace_)
    return groups


def _lemmatize_spacy_group(group: list) -> "LemmaToken":
    if len(group) == 1:
        tok = group[0]
        # An empty lemma (rare) still produces one entry, not zero - the
        # caller must get exactly one LemmaToken per surface-word position,
        # with no positions silently dropped. An empty-string lemma simply
        # never matches a dictionary word, the same as any other lemma with
        # no match (see ReelCreationService._tokenize_sentence).
        lemma = strip_diacritics(tok.lemma_.strip().lower())
        return LemmaToken(lemma=lemma, part_of_speech=_UPOS_MAP.get(tok.pos_))

    # A contraction: "I'm" -> "i am", "don't" -> "do not" - a multi-word
    # phrase lemma, looked up in `words` the same way a single-word lemma
    # is (some dictionaries store fixed phrases too, e.g. part_of_speech
    # "phrase").
    parts = [
        _CLITIC_EXPANSIONS.get(tok.text.lower().replace("’", "'"), tok.lemma_.strip().lower())
        for tok in group
    ]
    return LemmaToken(lemma=strip_diacritics(" ".join(parts)), part_of_speech="phrase")


_stanza_pipelines = {}


def _get_stanza_pipeline(lang_code: str):
    # Lazy + cached, same as _get_spacy_model. stanza.Pipeline downloads
    # its model resources on first use if missing (pre-downloaded in
    # Docker builds instead, so this is a no-op there).
    if lang_code not in _stanza_pipelines:
        import stanza
        _stanza_pipelines[lang_code] = stanza.Pipeline(lang_code, processors="tokenize,pos,lemma", verbose=False)
    return _stanza_pipelines[lang_code]


def _lemmatize_stanza_token(tok) -> LemmaToken:
    # Stanza distinguishes surface tokens from the (possibly several)
    # dependency-tree "words" they expand to - e.g. Greek "στη" is one
    # token but two words ("σε" + "ο", roughly "to" + "the"). This is the
    # same shape of problem spaCy's English contractions caused, and the
    # same fix: one LemmaToken per token, joining multiple words into a
    # phrase rather than letting them consume separate positions.
    words = tok.words
    if len(words) == 1:
        w = words[0]
        lemma = strip_diacritics((w.lemma or w.text).strip().lower())
        # Every Greek definite article form (ο/η/το/της/τα/των/...)
        # lemmatizes to the same citation form "ο" regardless of its
        # actual gender/case/number - linking every occurrence to that one
        # generic dictionary entry isn't useful, so skip rather than match.
        if w.upos == "DET" and lemma == "ο":
            return LemmaToken(lemma="", part_of_speech=None)
        return LemmaToken(lemma=lemma, part_of_speech=_UPOS_MAP.get(w.upos))

    parts = [strip_diacritics((w.lemma or w.text).strip().lower()) for w in words]
    return LemmaToken(lemma=" ".join(parts), part_of_speech="phrase")


_hazm_normalizer = None
_hazm_lemmatizer = None


def _get_hazm():
    global _hazm_normalizer, _hazm_lemmatizer
    if _hazm_lemmatizer is None:
        from hazm import Lemmatizer, Normalizer
        _hazm_normalizer = Normalizer()
        _hazm_lemmatizer = Lemmatizer()
    return _hazm_normalizer, _hazm_lemmatizer


_hazm_tokenizer = None


def _get_hazm_tokenizer():
    # Not hazm's word_tokenize(): that reads its word lists from disk again on
    # every call.
    global _hazm_tokenizer
    if _hazm_tokenizer is None:
        from hazm import WordTokenizer
        _hazm_tokenizer = WordTokenizer()
    return _hazm_tokenizer


_hazm_informal_normalizer = None


def _get_hazm_informal():
    global _hazm_informal_normalizer
    if _hazm_informal_normalizer is None:
        from hazm import InformalNormalizer
        _hazm_informal_normalizer = InformalNormalizer()
    return _hazm_informal_normalizer


def _resolve_hazm_lemma(lemmatizer, informal_normalizer, tok: str) -> str:
    """Try the token as typed first. Only if hazm's Lemmatizer doesn't
    recognize it at all (returns it unchanged) do we try
    InformalNormalizer's first candidate instead - e.g. "میخوام" (typed
    without the standard half-space) isn't recognized directly, but
    InformalNormalizer corrects it to "می‌خواهم" first, which IS
    recognized. Trying the informal-normalized form unconditionally
    instead would also "fix" already-correctly-typed words into garbled
    nonsense (tested: "می‌خواستم" -> "می‌خواهستم", not a real word) - so
    this try-original-first order matters.
    """
    raw_lemma = lemmatizer.lemmatize(tok)
    if raw_lemma != tok:
        return raw_lemma

    candidates = informal_normalizer.normalize(tok)
    if len(candidates) == 1 and len(candidates[0]) == 1:
        first_candidate = candidates[0][0][0]
        if first_candidate != tok:
            return lemmatizer.lemmatize(first_candidate)

    return raw_lemma


# Persian possessive enclitics, mapped to the pronoun they stand for.
# Includes both spellings (formal تان/شان/مان and colloquial تون/شون/مون)
# and the alef-buffered variants used after a vowel-ending root (e.g.
# "خانه" + "ات" -> "خانه‌ات", not "خانهت") - since the suffix is detected
# by diffing the ORIGINAL token against hazm's root, not the informal-
# normalized intermediate, both spellings can appear literally.
_POSSESSIVE_SUFFIX_TO_PRONOUN = {
    "شان": "آنها", "مان": "ما", "تان": "شما",
    "شون": "آنها", "مون": "ما", "تون": "شما",
    "اشان": "آنها", "امان": "ما", "اتان": "شما",
    "اشون": "آنها", "امون": "ما", "اتون": "شما",
    "ش": "او", "م": "من", "ت": "تو",
    "اش": "او", "ام": "من", "ات": "تو",
}


def _detect_possessive_expansion(token: str, root: str) -> Optional[str]:
    """If hazm safely reduced `token` to `root` (validated against hazm's
    own dictionary - see _resolve_hazm_lemma) by stripping what is
    specifically a possessive suffix, returns the expanded "root pronoun"
    form (e.g. "مادر من" for "مادرم"). Returns None if `root` isn't a
    prefix of `token`, or the stripped part isn't one of the known
    possessive suffixes - hazm's stemmer strips other suffix types too
    (plurals, comparatives, ...), which this must not misidentify as
    possessive.
    """
    if root == token or not token.startswith(root):
        return None
    removed = token[len(root):].lstrip("‌")
    pronoun = _POSSESSIVE_SUFFIX_TO_PRONOUN.get(removed)
    return f"{root} {pronoun}" if pronoun else None


# Words that only look like they have a spoken ending: "I" (humble), a name, and
# a form of رسیدن. Without it they would open "بند", "زهر" and "برس".
_FARSI_NO_SPOKEN_ENDING = {"بنده", "زهرا", "برسه"}


def _without_spoken_ending(tok: str) -> Optional[str]:
    """`tok` without a plural "ها" / "ا" ("مردا" -> "مرد") or the "ه" that is
    short for "است" ("تلخه" -> "تلخ"). hazm has many of these in its own word
    list, so it leaves them as they are. Only a guess: "قهوه" ends in "ه" too."""
    if tok in _FARSI_NO_SPOKEN_ENDING:
        return None
    for ending in ("ها", "ا", "ه"):
        if tok.endswith(ending):
            word = tok[:-len(ending)].rstrip("\u200c")
            return word if len(word) >= 2 else None
    return None


def _command_infinitive(lemmatizer, informal_normalizer, tok: str) -> Optional[str]:
    """The infinitive of a command like "بخور", "نرو" or "بگین". hazm only
    knows the formal plural ("بخورید"), so build that and look it up. The root
    it finds must be the one in `tok`: "بارید" is a verb form too, but that
    doesn't make "بار" (load) a command."""
    if len(tok) < 3 or tok[0] not in "بن":
        return None

    # Spoken plural "بخورین" / "بگین" -> "بخور" / "بگ"
    stem = tok[1:-2] if tok.endswith("ین") and len(tok) >= 4 else tok[1:]
    formal_forms = [f"{tok[0]}{stem}ید", f"{tok[0]}{stem}یید"]
    formal_forms += [c[0] for word in informal_normalizer.normalize(tok) for c in word if c and c[0] != tok]
    for formal in formal_forms:
        past_root, separator, present_root = lemmatizer.lemmatize(formal).partition("#")
        # The present root of "بگو" is "گوی", and spoken "بگین" drops the "و" too
        roots = [present_root]
        if present_root.endswith("وی"):
            roots += [present_root[:-1], present_root[:-2]]
        if separator and past_root and stem and stem in roots:
            return past_root + "ن"
    return None


# Everything that can differ between a sentence and hazm's tokens without
# being a different letter: harakat, spaces, semi-spaces, tatweel, and the "_"
# hazm joins multi-word verbs with.
_NON_LETTERS_RE = re.compile("[\u064b-\u0652\u0670\\s\u200c\u0640_]")


def _app_word_positions(text: str, tokens: List[str], normalizer) -> Optional[List[Tuple[int, ...]]]:
    """For each hazm token, the app words it covers. hazm splits off
    punctuation and sometimes joins words, so its own numbering drifts from
    the app's; both hold the same letters in the same order, so line them up
    by letter. Returns None if the letters differ."""
    letters = []
    owners = []
    for position, word in enumerate(text.split(), start=1):
        word_letters = _NON_LETTERS_RE.sub("", normalizer.normalize(word))
        letters.append(word_letters)
        owners.extend([position] * len(word_letters))

    token_letters = [_NON_LETTERS_RE.sub("", tok) for tok in tokens]
    if "".join(letters) != "".join(token_letters):
        return None

    result = []
    start = 0
    for tok in token_letters:
        result.append(tuple(sorted(set(owners[start:start + len(tok)]))))
        start += len(tok)
    return result


def lemmatize(text: str, language_code: str) -> Optional[List[LemmaToken]]:
    """One LemmaToken per surface token, in sentence order.

    Returns None if `language_code` has no lemmatizer wired up - the
    caller should skip tokenization entirely for that sentence, not
    insert anything.
    """
    if language_code in _SPACY_MODEL_BY_LANGUAGE:
        nlp = _get_spacy_model(_SPACY_MODEL_BY_LANGUAGE[language_code])
        doc = nlp(text)
        groups = _group_spacy_tokens_by_surface_word(doc)
        return [_lemmatize_spacy_group(group) for group in groups]

    if language_code in _STANZA_MODEL_BY_LANGUAGE:
        nlp = _get_stanza_pipeline(_STANZA_MODEL_BY_LANGUAGE[language_code])
        doc = nlp(text)
        return [
            _lemmatize_stanza_token(tok)
            for sent in doc.sentences
            for tok in sent.tokens
            if not (len(tok.words) == 1 and tok.words[0].upos == "PUNCT")
        ]

    if language_code == "fa":
        normalizer, lemmatizer = _get_hazm()
        informal_normalizer = _get_hazm_informal()

        tokens = _get_hazm_tokenizer().tokenize(normalizer.normalize(text))

        # The normalizer strips harakat, which is all that tells the vowels
        # "اُ", "اِ" and "اَ" apart - so recover each lone alef's original
        # spelling, in order. Skipped if the two sides don't line up.
        alefs = [w for w in text.split() if _LONE_ALEF_RE.fullmatch(w)]
        if len(alefs) != tokens.count("\u0627"):
            alefs = []
        alefs = iter(alefs)

        result = []
        for tok in tokens:
            # hazm reads single letters as words ("ب" -> "به", "م" -> a form
            # of "to be"), so never lemmatize them. "و" is the exception: it's
            # the word "and" unless it's the whole subtitle.
            if tok in _FARSI_LETTERS and (tok != "و" or len(tokens) == 1):
                letter = next(alefs, tok) if tok == "\u0627" else tok
                result.append(LemmaToken(lemma=letter, part_of_speech="letter"))
                continue
            if tok in _FARSI_SPOKEN_FORMS:
                result.append(LemmaToken(lemma=_FARSI_SPOKEN_FORMS[tok], part_of_speech=None))
                continue
            if tok in _FARSI_IRREGULAR_COMMANDS:
                result.append(LemmaToken(lemma=_FARSI_IRREGULAR_COMMANDS[tok], part_of_speech="verb"))
                continue
            raw_lemma = _resolve_hazm_lemma(lemmatizer, informal_normalizer, tok)
            expanded = None
            if "#" in raw_lemma:
                # hazm returns "pastRoot#presentRoot" for recognized verbs
                # (e.g. "رفت#رو" for می‌روم) - the dictionary stores
                # infinitives, which are simply pastRoot + "ن".
                # The past root is empty for forms of هست ("#هست"), whose
                # infinitive is بودن.
                lemma = (raw_lemma.split("#", 1)[0] or "بود") + "ن"
                pos = "verb"
            else:
                lemma = raw_lemma
                pos = None
                # Must run on hazm's raw (undiacritized-but-not-yet-lowered)
                # output, before strip_diacritics/lower below - it does
                # exact prefix matching against what hazm actually returned.
                expanded = _detect_possessive_expansion(tok, raw_lemma)
            result.append(LemmaToken(
                lemma=strip_diacritics(lemma).lower(),
                part_of_speech=pos,
                expanded=expanded,
                command_verb=None if pos == "verb" else _command_infinitive(lemmatizer, informal_normalizer, tok),
                without_ending=None if pos == "verb" else _without_spoken_ending(tok),
            ))

        positions = _app_word_positions(text, tokens, normalizer)
        if positions is None:
            print(f"  WARNING: can't line up hazm's words with the app's, links may be off: {text}")
            return result
        return [token._replace(positions=p) for token, p in zip(result, positions)]

    return None
