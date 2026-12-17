import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

// No real database in unit tests
vi.mock('../src/db/postgres.js', () => ({
  findOrCreateUser: async (id) => ({ id }),
}));

// Only the token "valid" is accepted
vi.mock('jose', () => ({
  createRemoteJWKSet: () => null,
  jwtVerify: async (token) => {
    if (token !== 'valid') throw new Error('bad token');
    return { payload: { sub: 'user-1' } };
  },
}));

import app from '../src/app.js';

describe('user-service API', () => {
  it('GET /health returns 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/users/me without a token returns 401', async () => {
    const res = await request(app).get('/api/users/me');
    expect(res.status).toBe(401);
  });

  it('GET /api/users/me with a malformed token returns 401', async () => {
    const res = await request(app).get('/api/users/me').set('Authorization', 'Bearer nope');
    expect(res.status).toBe(401);
  });

  it('GET /api/users/me with a valid token returns the user', async () => {
    const res = await request(app).get('/api/users/me').set('Authorization', 'Bearer valid');
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe('user-1');
  });

  it('GET /api/users/openapi.json returns the spec', async () => {
    const res = await request(app).get('/api/users/openapi.json');
    expect(res.body.paths['/api/users/me']).toBeDefined();
  });
});
