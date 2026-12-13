import { normalizeWord } from '@/utils/wordNormalizer';

/**
 * Check that every character in a (already-normalized) word belongs to the
 * expected script for the given language.
 */
export function isValidWordForLang(word, langCode) {
    if (langCode === 'el') {
        // Greek and Coptic Unicode block (covers all basic + extended Greek)
        return /^[\u0391-\u03FF]+$/.test(word);
    }
    if (langCode === 'fa') {
        // Arabic Unicode block — covers all Persian / Farsi base letters
        return /^[\u0600-\u06FF]+$/.test(word);
    }
    return /^[A-Z]+$/.test(word);
}

/**
 * Returns true for right-to-left languages.
 */
export function isRTL(langCode) {
    return langCode === 'fa' || langCode === 'ar' || langCode === 'he';
}

/**
 * Whether a dictionary word can be on the board: 3 to 8 letters once
 * normalized, all in the language's script. Single letters and phrases can't.
 */
export function isBoardWord(writtenForm, langCode) {
    const word = normalizeWord(writtenForm, langCode);
    return word.length > 2 && word.length <= 8 && isValidWordForLang(word, langCode);
}
