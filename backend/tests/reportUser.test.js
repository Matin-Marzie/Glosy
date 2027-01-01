import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import pool from '../config/db.js';
import { createTestUser, deleteTestUser, closeTestPool } from './helpers/testUser.js';

describe('POST /api/v1/user/:id/report', () => {
  let reporter, reported, token;

  beforeAll(async () => {
    reporter = await createTestUser('reporter');
    reported = await createTestUser('reported');
    token = jwt.sign({ id: reporter.id }, process.env.ACCESS_TOKEN_SECRET);
  });

  afterAll(async () => {
    await deleteTestUser(reporter.id);
    await deleteTestUser(reported.id);
    await closeTestPool();
  });

  const report = (id, body) =>
    request(app).post(`/api/v1/user/${id}/report`).set('Authorization', `Bearer ${token}`).send(body);

  it('keeps one report per reporter, with the latest reason', async () => {
    expect((await report(reported.id, { reason: 'spam' })).status).toBe(200);
    expect((await report(reported.id, { reason: 'other' })).status).toBe(200);

    const { rows } = await pool.query('SELECT user_id, reason FROM user_reports WHERE reported_user_id = $1', [reported.id]);
    expect(rows).toEqual([{ user_id: reporter.id, reason: 'other' }]);
  });

  it('rejects an unknown reason, your own profile and a missing user', async () => {
    expect((await report(reported.id, { reason: 'boring' })).status).toBe(400);
    expect((await report(reporter.id, { reason: 'spam' })).status).toBe(400);
    expect((await report(999999999, { reason: 'spam' })).status).toBe(404);
  });

  it('needs an account', async () => {
    const res = await request(app).post(`/api/v1/user/${reported.id}/report`).send({ reason: 'spam' });
    expect(res.status).toBe(401);
  });
});
