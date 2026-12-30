import request from 'supertest';
import app from '../app.js';
import pool from '../config/db.js';
import { generateAccessToken } from '../utils/tokens.js';
import { createTestUser, deleteTestUser, closeTestPool } from './helpers/testUser.js';

const URL = '/api/v1/user/known-translations';

describe('GET /api/v1/user/known-translations', () => {
  let user;
  let auth;
  let current;
  const langs = {}; // learning, native, other -> { id, code }
  const words = {}; // name -> id

  const addLanguage = async (nativeId, learningId, isCurrent) => {
    const { rows: [row] } = await pool.query(
      `INSERT INTO user_languages (user_id, native_language_id, learning_language_id, is_current_language)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [user.id, nativeId, learningId, isCurrent]
    );
    return row.id;
  };
  const know = (wordId, userLanguagesId, fsrsState) => pool.query(
    'INSERT INTO user_vocabulary (user_id, word_id, user_languages_id, fsrs_state) VALUES ($1, $2, $3, $4)',
    [user.id, wordId, userLanguagesId, fsrsState]
  );

  beforeAll(async () => {
    user = await createTestUser('known');
    auth = `Bearer ${generateAccessToken(user)}`;

    for (const name of ['learning', 'native', 'other']) {
      const code = `${name[0]}${Math.floor(Math.random() * 1e8)}`;
      const { rows: [row] } = await pool.query(
        'INSERT INTO languages (name, code) VALUES ($1, $2) RETURNING id, code', [`Test ${code}`, code]
      );
      langs[name] = row;
    }
    for (const [name, lang] of [
      ['water', 'learning'], ['fire', 'learning'],
      ['nativeWater', 'native'],
      ['otherWaterNew', 'other'], ['otherWaterReview', 'other'], ['otherWaterUnknown', 'other'], ['otherFire', 'other'],
    ]) {
      const { rows: [row] } = await pool.query(
        'INSERT INTO words (written_form, language_id) VALUES ($1, $2) RETURNING id', [name, langs[lang].id]
      );
      words[name] = row.id;
    }
    for (const [from, to] of [
      ['water', 'nativeWater'], ['water', 'otherWaterNew'], ['water', 'otherWaterReview'],
      ['water', 'otherWaterUnknown'], ['fire', 'otherFire'],
    ]) {
      await pool.query('INSERT INTO word_translations (word_id, translation_word_id) VALUES ($1, $2)', [words[from], words[to]]);
    }

    current = await addLanguage(langs.native.id, langs.learning.id, true);
    const other = await addLanguage(langs.native.id, langs.other.id, false);
    // The same language learned from another one: its words must not repeat
    const otherAgain = await addLanguage(langs.learning.id, langs.other.id, false);
    const nativeToo = await addLanguage(langs.other.id, langs.native.id, false);
    await know(words.otherWaterNew, other, 0);
    await know(words.otherWaterReview, other, 2);
    await know(words.otherWaterReview, otherAgain, 2);
    await know(words.nativeWater, nativeToo, 2);
  });

  afterAll(async () => {
    await deleteTestUser(user.id);
    const ids = Object.values(langs).map((l) => l.id);
    await pool.query('DELETE FROM word_translations WHERE word_id = ANY($1)', [Object.values(words)]);
    await pool.query('DELETE FROM words WHERE language_id = ANY($1)', [ids]);
    await pool.query('DELETE FROM languages WHERE id = ANY($1)', [ids]);
    await closeTestPool();
  });

  it('returns known words of other languages in any FSRS state, without the native language', async () => {
    const res = await request(app).get(URL).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user_languages_id: current,
      known_translations: {
        [langs.other.code]: { [words.water]: 'otherWaterNew, otherWaterReview' },
      },
    });
  });

  it('needs a signed-in user', async () => {
    const res = await request(app).get(URL);
    expect(res.status).toBe(401);
  });
});
