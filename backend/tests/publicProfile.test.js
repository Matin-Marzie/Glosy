import request from 'supertest';
import app from '../app.js';
import pool from '../config/db.js';
import { createTestUser, deleteTestUser, closeTestPool } from './helpers/testUser.js';

describe('GET /api/v1/user/:id', () => {
  let user;
  const languageIds = [];

  beforeAll(async () => {
    user = await createTestUser('public');
    for (let i = 0; i < 2; i++) {
      const code = `p${Math.floor(Math.random() * 1e8)}`;
      const { rows: [row] } = await pool.query(
        'INSERT INTO languages (name, code) VALUES ($1, $2) RETURNING id', [`Test ${code}`, code]
      );
      languageIds.push(row.id);
    }
  });

  afterAll(async () => {
    await deleteTestUser(user.id);
    await pool.query('DELETE FROM languages WHERE id = ANY($1)', [languageIds]);
    await closeTestPool();
  });

  const getUser = async () => {
    const res = await request(app).get(`/api/v1/user/${user.id}`);
    expect(res.status).toBe(200);
    return res.body.data.user;
  };

  it('has 0 experience without languages', async () => {
    expect((await getUser()).experience).toBe(0);
  });

  it('adds up the experience of every language, and keeps private fields out', async () => {
    const [a, b] = languageIds;
    await pool.query(
      `INSERT INTO user_languages (user_id, native_language_id, learning_language_id, experience, is_current_language)
       VALUES ($1, $2, $3, 120, true), ($1, $3, $2, 80, false)`,
      [user.id, a, b]
    );

    const profile = await getUser();
    expect(profile.experience).toBe(200);
    expect(Object.keys(profile).sort()).toEqual([
      'bio', 'experience', 'first_name', 'id', 'joined_date', 'last_name', 'link', 'profile_picture', 'streak', 'username',
    ]);
  });
});
