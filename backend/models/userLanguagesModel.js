import pool from '../config/db.js';

const PROFICIENCY_LEVELS = ['N', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'EX'];

const userLanguagesModel = {
  // Create new user language entries
  // languages: [{ native_language.id, learning_language.id, created_at, proficiency_level, experience, is_current_language }]
  async add(userId, languages) {
    const values = [];
    const placeholders = languages.map((l, i) => {
      const base = i * 7;
      values.push(
        userId,
        l.native_language.id,
        l.learning_language.id,
        l.created_at,
        l.proficiency_level,
        l.experience,
        l.is_current_language // database sets to false by default
      );
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`;
    }).join(',');

    const query = `
    WITH inserted AS (
      INSERT INTO user_languages
        (user_id, native_language_id, learning_language_id, created_at, proficiency_level, experience, is_current_language)
      VALUES
        ${placeholders}
      RETURNING *
    )
    SELECT i.*, 
          bl.id AS native_language_id, bl.name AS native_language_name, bl.code AS native_language_code,
          ll.id AS learning_language_id, ll.name AS learning_language_name, ll.code AS learning_language_code
    FROM inserted i
    JOIN languages bl ON i.native_language_id = bl.id
    JOIN languages ll ON i.learning_language_id = ll.id;
    `;

    const result = await pool.query(query, values);
    return result.rows.map(row => ({
      id: row.id,
      created_at: row.created_at,
      proficiency_level: row.proficiency_level,
      experience: row.experience,
      level_percent: row.level_percent,
      is_current_language: row.is_current_language,
      native_language: {
        id: row.native_language_id,
        name: row.native_language_name,
        code: row.native_language_code,
      },
      learning_language: {
        id: row.learning_language_id,
        name: row.learning_language_name,
        code: row.learning_language_code,
      },
    }));
  },

  // Get all user languages
  async get(userId) {
    const query = `
      SELECT ul.*, 
             bl.id AS native_language_id, bl.name as native_language_name, bl.code as native_language_code,
             ll.id AS learning_language_id, ll.name as learning_language_name, ll.code as learning_language_code
      FROM user_languages ul
      JOIN languages bl ON ul.native_language_id = bl.id
      JOIN languages ll ON ul.learning_language_id = ll.id
      WHERE ul.user_id = $1
    `;

    const result = await pool.query(query, [userId]);

    return result.rows.map(row => ({
      id: row.id,
      created_at: row.created_at,
      proficiency_level: row.proficiency_level,
      experience: row.experience,
      level_percent: row.level_percent,
      is_current_language: row.is_current_language,
      native_language: {
        id: row.native_language_id,
        name: row.native_language_name,
        code: row.native_language_code,
      },
      learning_language: {
        id: row.learning_language_id,
        name: row.learning_language_name,
        code: row.learning_language_code,
      },
    }));
  },















  // Set a single language as the user's current one (unsets all others in the same statement)
  async setCurrent(userId, userLanguagesId) {
    const query = `
      UPDATE user_languages
      SET is_current_language = (id = $2)
      WHERE user_id = $1
    `;
    await pool.query(query, [userId, userLanguagesId]);
  },


  // Delete a user language entry
  async delete(userId, native_language_id, learning_language_id) {
    const query = `
      DELETE FROM user_languages
      WHERE native_language_id = $1 AND learning_language_id = $2 AND user_id = $3
      RETURNING *
    `;

    const result = await pool.query(query, [native_language_id, learning_language_id, userId]);
    return result.rows[0];
  },

  // Delete a user language entry by its own id. Cascades to user_vocabulary
  // (fk_user_vocabulary_user_languages ON DELETE CASCADE), so that language's
  // learned words are removed automatically.
  async deleteById(userId, userLanguagesId) {
    const query = `
      DELETE FROM user_languages
      WHERE id = $1 AND user_id = $2
      RETURNING *
    `;

    const result = await pool.query(query, [userLanguagesId, userId]);
    return result.rows[0];
  },


  // Save a language's level and how much of it is learned (level_percent).
  // Ignored when the level is lower than the stored one: a phone that hasn't
  // seen a level-up made on another phone still sends the old level, and its
  // percentage is about that level. percent is optional (older app versions
  // don't send it); a new level then starts at 0.
  async saveLevelProgress(userId, userLanguagesId, level, percent = null) {
    const query = `
      UPDATE user_languages
      SET proficiency_level = $3::text,
          level_percent = COALESCE(
            $5::smallint,
            CASE WHEN proficiency_level = $3::text THEN level_percent ELSE 0 END
          )
      WHERE id = $1 AND user_id = $2
        AND array_position($4::text[], $3::text) >= array_position($4::text[], proficiency_level::text)
    `;
    await pool.query(query, [userLanguagesId, userId, level, PROFICIENCY_LEVELS, percent]);
  },

  // Save a language's XP. It only ever grows, so a lower value comes from a
  // phone that hasn't seen what another one earned, and is ignored.
  async saveExperience(userId, userLanguagesId, experience) {
    const query = `
      UPDATE user_languages
      SET experience = $3
      WHERE id = $1 AND user_id = $2 AND experience < $3
    `;
    await pool.query(query, [userLanguagesId, userId, experience]);
  },

  // Havn't used yet
  // Update user language progress
  async updateProgress(userLanguageId, updates) {
    const allowedFields = ['proficiency_level', 'experience', 'score'];
    const fields = [];
    const values = [];
    let paramCount = 1;

    Object.keys(updates).forEach((key) => {
      if (allowedFields.includes(key) && updates[key] !== undefined) {
        fields.push(`${key} = $${paramCount}`);
        values.push(updates[key]);
        paramCount++;
      }
    });

    if (fields.length === 0) {
      return null;
    }

    values.push(userLanguageId);
    const query = `
      UPDATE user_languages 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await pool.query(query, values);
    return result.rows[0];
  },
};

export default userLanguagesModel;
