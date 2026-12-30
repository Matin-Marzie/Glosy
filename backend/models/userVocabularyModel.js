import pool from '../config/db.js';
import { batchUpdateByKey } from '../utils/batchUpdate.js';

// Field order used whenever a controller serializes user_vocabulary (keyed
// by word_id) as columnar JSON - see utils/columnar.js's toColumnarFromKeyedObject.
export const VOCABULARY_FIELD_COLUMNS = ['last_review', 'created_at', 'review_count', 'next_review_at', 'stability', 'difficulty', 'lapses', 'fsrs_state', 'learning_steps'];

const userVocabularyModel = {

     // fetch user vocabulary of current language
    async get(userId, userLanguagesId) {
        const query = `
        SELECT
            word_id,
            user_languages_id,
            last_review,
            created_at,
            review_count,
            next_review_at,
            stability,
            difficulty,
            lapses,
            fsrs_state,
            learning_steps
        FROM user_vocabulary
        WHERE user_id = $1 AND user_languages_id = $2
    `;

        const result = await pool.query(query, [userId, userLanguagesId]);
        // reshape → { wordId: { last_review, created_at, review_count, next_review_at, stability, difficulty, lapses, fsrs_state, learning_steps } }
        return result.rows.reduce((acc, row) => {
            acc[row.word_id] = {
                last_review: row.last_review,
                created_at: row.created_at,
                review_count: row.review_count,
                next_review_at: row.next_review_at,
                stability: row.stability,
                difficulty: row.difficulty,
                lapses: row.lapses,
                fsrs_state: row.fsrs_state,
                learning_steps: row.learning_steps,
            };
            return acc;
        }, {});
    },

    /**
     * Translations of the current language's words that the user has in their
     * vocabulary for another language they learn, e.g. the Greek for Farsi
     * words. Every word in the vocabulary counts, whatever its FSRS state. The
     * native language is left out: the dictionary already has those.
     *
     * @returns {Object} { languageCode: { wordId: 'translation, translation' } }
     */
    async getKnownTranslations(userId, userLanguagesId) {
        // The known words are found first, on their own (MATERIALIZED). As one
        // plain join, Postgres searched all translations once per known word,
        // which took 5 seconds instead of 25 ms.
        const query = `
        WITH pair AS MATERIALIZED (
            SELECT learning_language_id, native_language_id
            FROM user_languages
            WHERE id = $2 AND user_id = $1
        ),
        known AS MATERIALIZED (
            SELECT id, written_form, language_id
            FROM words
            WHERE id IN (SELECT word_id FROM user_vocabulary WHERE user_id = $1)
              AND language_id NOT IN (
                SELECT learning_language_id FROM pair
                UNION ALL
                SELECT native_language_id FROM pair
              )
        )
        SELECT
            t.word_id,
            l.code,
            STRING_AGG(DISTINCT k.written_form, ', ') AS translations
        FROM known k
        JOIN word_translations t ON t.translation_word_id = k.id
        JOIN words w
            ON w.id = t.word_id
            AND w.language_id = (SELECT learning_language_id FROM pair)
        JOIN languages l ON l.id = k.language_id
        GROUP BY t.word_id, l.code
        `;

        const result = await pool.query(query, [userId, userLanguagesId]);
        return result.rows.reduce((acc, row) => {
            (acc[row.code] ??= {})[row.word_id] = row.translations;
            return acc;
        }, {});
    },

    // Add vocabulary words for user and return only current language words
    async add(userId, userVocabulary, currentUserLanguagesId) {
        const values = [];
        const placeholders = userVocabulary.map(([wordId, data], i) => {
            const base = i * 12;
            values.push(
                userId,
                Number(wordId),
                currentUserLanguagesId,
                data.last_review,
                data.created_at,
                data.review_count ?? 0,
                data.next_review_at ?? data.created_at,
                data.stability ?? null,
                data.difficulty ?? null,
                data.lapses ?? 0,
                data.fsrs_state ?? 0,
                data.learning_steps ?? 0
            );
            return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12})`;
        }).join(',');
        // Add filter param
        values.push(currentUserLanguagesId);
        const query = `
            WITH inserted AS (
            INSERT INTO user_vocabulary
                (user_id, word_id, user_languages_id, last_review, created_at, review_count, next_review_at, stability, difficulty, lapses, fsrs_state, learning_steps)
            VALUES ${placeholders}
            -- Safe to send again: when a sync stored the word but the app
            -- never got the answer (connection lost, server restarted), the
            -- app sends the same insert again. Failing on the duplicate would
            -- fail that whole sync and every retry, so nothing from the phone
            -- would sync any more. The app's copy is the newest (it includes
            -- reviews since), so it replaces the stored state; created_at
            -- keeps the first time the word was added.
            ON CONFLICT (user_id, word_id, user_languages_id) DO UPDATE SET
                last_review = EXCLUDED.last_review,
                review_count = EXCLUDED.review_count,
                next_review_at = EXCLUDED.next_review_at,
                stability = EXCLUDED.stability,
                difficulty = EXCLUDED.difficulty,
                lapses = EXCLUDED.lapses,
                fsrs_state = EXCLUDED.fsrs_state,
                learning_steps = EXCLUDED.learning_steps
            RETURNING *
            )
            SELECT
                word_id,
                user_languages_id,
                last_review,
                created_at,
                review_count,
                next_review_at,
                stability,
                difficulty,
                lapses,
                fsrs_state,
                learning_steps
            FROM inserted
            WHERE user_languages_id = $${values.length};
        `;
        const result = await pool.query(query, values);
        // reshape → { wordId: { last_review, created_at, review_count, next_review_at, stability, difficulty, lapses, fsrs_state, learning_steps } }
        return result.rows.reduce((acc, row) => {
            acc[row.word_id] = {
                last_review: row.last_review,
                created_at: row.created_at,
                review_count: row.review_count,
                next_review_at: row.next_review_at,
                stability: row.stability,
                difficulty: row.difficulty,
                lapses: row.lapses,
                fsrs_state: row.fsrs_state,
                learning_steps: row.learning_steps,
            };
            return acc;
        }, {});
    },


    // Update vocabulary words. One set-based UPDATE per chunk of rows inside a
    // single transaction (see utils/batchUpdate.js) instead of a query per word;
    // ids that no longer exist are skipped, and unsent fields keep their value.
    async update(userId, userLanguagesId, updates) {
        const rows = await batchUpdateByKey({
            table: 'user_vocabulary',
            keyColumn: 'word_id',
            fields: [
                { name: 'last_review', type: 'timestamptz' },
                { name: 'review_count', type: 'integer' },
                { name: 'next_review_at', type: 'timestamptz' },
                { name: 'stability', type: 'double precision' },
                { name: 'difficulty', type: 'double precision' },
                { name: 'lapses', type: 'smallint' },
                { name: 'fsrs_state', type: 'smallint' },
                { name: 'learning_steps', type: 'smallint' },
            ],
            returning: ['word_id', 'user_languages_id', 'last_review', 'created_at', 'review_count', 'next_review_at', 'stability', 'difficulty', 'lapses', 'fsrs_state', 'learning_steps'],
            userId,
            userLanguagesId,
            updates,
        });

        // Reshape results to match expected format
        return rows.reduce((acc, row) => {
            acc[row.word_id] = {
                last_review: row.last_review,
                created_at: row.created_at,
                review_count: row.review_count,
                next_review_at: row.next_review_at,
                stability: row.stability,
                difficulty: row.difficulty,
                lapses: row.lapses,
                fsrs_state: row.fsrs_state,
                learning_steps: row.learning_steps,
            };
            return acc;
        }, {});
    },

    // delete vocabulary words
    async deleteVocabulary(userId, [wordIds]) {
        const query = `
        DELETE FROM user_vocabulary
        WHERE user_id = $1 AND word_id = ANY($2)
        RETURNING *
        `;

        const result = await pool.query(query, [userId, wordIds]);
        return result.rows;
    },

    /**
     * Bulk add vocabulary for words of a given proficiency level and below (optionally
     * starting above another level, to seed only the gap between two levels).
     * Used during registration to auto-add words the user already "knows", and
     * during login-merge to backfill the gap when a language's proficiency
     * level gets bumped up without a fresh registration.
     *
     * Seeded words go straight into FSRS Review state (not New), with an
     * initial stability based on how many levels below the target
     * proficiencyLevel the word's own level is (distance 0 = the target
     * level itself) - each word's actual stability is picked at random from
     * a range rather than all sharing one value, so a large vocabulary
     * doesn't all become due on the exact same day:
     *   distance 0  -> 1 to 60 days
     *   distance 1  -> 60 to 120 days
     *   distance 2  -> 120 to 180 days
     *   distance 3+ -> 365 days, which the app counts as learned: it never
     *                  asks to review a word from 180 days of stability on
     *                  (NO_REVIEW_STABILITY_DAYS in frontend/utils/fsrs.ts)
     * The app seeds guests with the same numbers (seedFieldsForDistance in
     * frontend/utils/fsrs.ts).
     * The intuition: the closer a word's level is to the target, the more
     * recently it would've been learned and the less reinforced it is;
     * more foundational levels further below are assumed well-known.
     *
     * @param {number} userId - User's ID
     * @param {number} userLanguagesId - user_languages ID for the current language
     * @param {number} learningLanguageId - Learning language ID
     * @param {string} proficiencyLevel - Level to seed up to, inclusive (N, A1, A2, B1, B2, C1, C2, EX)
     * @param {Date|string} joinedDate - Date to use for created_at and last_review
     * @param {string} fromProficiencyLevel - Level to seed from (default 'N', i.e. seed everything up to proficiencyLevel)
     * @returns {Object} Vocabulary object { wordId: { last_review, created_at, review_count, next_review_at, stability, difficulty, lapses, fsrs_state, learning_steps } }
     */
    async addByProficiencyLevel(userId, userLanguagesId, learningLanguageId, proficiencyLevel, joinedDate = null, fromProficiencyLevel = 'N') {
        // Proficiency levels in order
        const PROFICIENCY_LEVELS = ['N', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'EX'];
        const levelIndex = PROFICIENCY_LEVELS.indexOf(proficiencyLevel);
        const fromIndex = Math.max(0, PROFICIENCY_LEVELS.indexOf(fromProficiencyLevel));

        // If target level is at or below the starting level (or not found), there's no gap to seed
        if (levelIndex <= fromIndex) {
            return {};
        }

        // Levels from fromProficiencyLevel up to and including proficiencyLevel:
        // someone who picks B2 knows the B2 words too. A1 is picked by people
        // who only know the letters and basic phrases, so its own words are
        // left out. So are the EX words (place names, specialist terms): the
        // app saves that level once every C2 word is learned.
        const knownLevels = PROFICIENCY_LEVELS.slice(fromIndex, ['A1', 'EX'].includes(proficiencyLevel) ? levelIndex : levelIndex + 1);

        // [min, max) days, by distance; further below is learned
        const stabilityForDistance = (distance) => [[1, 60], [60, 120], [120, 180]][distance] ?? [365, 365];
        const SEEDED_DIFFICULTY = 5.0; // mid-scale default (FSRS difficulty ranges ~1-10)
        const SEEDED_FSRS_STATE = 2; // Review

        // Use joinedDate if provided, otherwise use NOW()
        const dateValue = joinedDate || new Date().toISOString();

        // Build a CASE w.level WHEN ... THEN ... END block for each end of the
        // range, so each word gets an initial FSRS stability based on the
        // distance of its own level from the target.
        const values = [userId, userLanguagesId, learningLanguageId, dateValue];
        let minCaseWhens = '';
        let maxCaseWhens = '';
        for (const level of knownLevels) {
            const distance = levelIndex - PROFICIENCY_LEVELS.indexOf(level);
            values.push(level, ...stabilityForDistance(distance));
            const levelParam = `$${values.length - 2}`;
            minCaseWhens += ` WHEN ${levelParam} THEN $${values.length - 1}::double precision`;
            maxCaseWhens += ` WHEN ${levelParam} THEN $${values.length}::double precision`;
        }
        values.push(knownLevels);
        const levelsArrayParam = `$${values.length}`;
        values.push(SEEDED_DIFFICULTY, SEEDED_FSRS_STATE);
        const difficultyParam = `$${values.length - 1}`;
        const fsrsStateParam = `$${values.length}`;

        // Each word gets its own random stability from its range, computed
        // once per row (seed_words CTE) and reused for both next_review_at
        // and stability so the two stay consistent with each other, matching
        // a genuinely-reviewed FSRS card's shape.
        const query = `
            WITH ranges AS (
                SELECT w.id AS word_id,
                    CASE w.level${minCaseWhens} END AS min_stability,
                    CASE w.level${maxCaseWhens} END AS max_stability
                FROM words w
                WHERE w.language_id = $3
                  AND w.level = ANY(${levelsArrayParam})
            ),
            seed_words AS (
                SELECT word_id,
                    min_stability + random() * (max_stability - min_stability) AS seeded_stability
                FROM ranges
            )
            INSERT INTO user_vocabulary (user_id, word_id, user_languages_id, last_review, created_at, review_count, next_review_at, stability, difficulty, lapses, fsrs_state, learning_steps)
            SELECT $1, word_id, $2,
                $4, $4, 0,
                $4::timestamptz + (INTERVAL '1 day' * seeded_stability),
                seeded_stability,
                ${difficultyParam}, 0, ${fsrsStateParam}, 0
            FROM seed_words
            -- A login merge can seed levels the account already has words from;
            -- those keep their own review history.
            ON CONFLICT (user_id, word_id, user_languages_id) DO NOTHING
            RETURNING word_id, last_review, created_at, review_count, next_review_at, stability, difficulty, lapses, fsrs_state, learning_steps
        `;

        const result = await pool.query(query, values);

        // Reshape to { wordId: { last_review, created_at, review_count, next_review_at, stability, difficulty, lapses, fsrs_state, learning_steps } }
        return result.rows.reduce((acc, row) => {
            acc[row.word_id] = {
                last_review: row.last_review,
                created_at: row.created_at,
                review_count: row.review_count,
                next_review_at: row.next_review_at,
                stability: row.stability,
                difficulty: row.difficulty,
                lapses: row.lapses,
                fsrs_state: row.fsrs_state,
                learning_steps: row.learning_steps,
            };
            return acc;
        }, {});
    },
};

export default userVocabularyModel;
