import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const mockDb = vi.hoisted(() => ({
  findOrCreateUser: vi.fn(),
  updateUserPreferences: vi.fn(),
  deleteUser: vi.fn(),
  listVehicles: vi.fn(),
  createVehicle: vi.fn(),
  updateVehicle: vi.fn(),
  deleteVehicle: vi.fn(),
  listFavourites: vi.fn(),
  addFavourite: vi.fn(),
  removeFavourite: vi.fn(),
}));

vi.mock('../src/db/postgres.js', () => mockDb);

vi.mock('jose', () => ({
  createRemoteJWKSet: () => null,
  jwtVerify: async (token) => {
    if (token === 'no-role') {
      return { payload: { sub: 'user-1', realm_access: { roles: [] } } };
    }
    if (token !== 'valid') throw new Error('bad token');
    return {
      payload: {
        sub: 'user-1',
        realm_access: { roles: ['default-roles-charge-finder'] },
      },
    };
  },
}));

import app from '../src/app.js';

const AUTH = { Authorization: 'Bearer valid' };
const VALID_UUID = '11111111-1111-4111-8111-111111111111';

describe('user-service API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.findOrCreateUser.mockResolvedValue({
      id: 'user-1',
      preferredPayment: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('GET /health returns 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/users/openapi.json returns the spec', async () => {
    const res = await request(app).get('/api/users/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.paths['/api/users/me']).toBeDefined();
    expect(res.body.paths['/api/users/me/vehicles']).toBeDefined();
    expect(res.body.paths['/api/users/me/favourites']).toBeDefined();
  });

  it('GET /api/users/me without or with invalid token returns 401', async () => {
    expect((await request(app).get('/api/users/me')).status).toBe(401);
    expect(
      (await request(app).get('/api/users/me').set('Authorization', 'Bearer nope')).status
    ).toBe(401);
  });

  it('GET /api/users/me without required realm role returns 403', async () => {
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', 'Bearer no-role');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Insufficient role');
  });

  it('GET /api/users/me returns the user', async () => {
    const res = await request(app).get('/api/users/me').set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe('user-1');
  });

  it('PATCH /api/users/me updates or rejects preferredPayment', async () => {
    mockDb.updateUserPreferences.mockResolvedValue({
      id: 'user-1',
      preferredPayment: 'Card',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    const res = await request(app)
      .patch('/api/users/me')
      .set(AUTH)
      .send({ preferredPayment: '  Card  ' });
    expect(res.status).toBe(200);
    expect(mockDb.updateUserPreferences).toHaveBeenCalledWith('user-1', 'Card');

    const badRes = await request(app)
      .patch('/api/users/me')
      .set(AUTH)
      .send({ preferredPayment: '   ' });
    expect(badRes.status).toBe(400);
  });

  it('GET /api/users/me/vehicles returns saved vehicles', async () => {
    mockDb.listVehicles.mockResolvedValue([
      { id: VALID_UUID, name: 'Polestar 2', connectorType: 'CCS', minPowerKw: 150 },
    ]);

    const res = await request(app).get('/api/users/me/vehicles').set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.vehicles).toHaveLength(1);
  });

  it('POST /api/users/me/vehicles requires name and allows decimal minPowerKw', async () => {
    mockDb.createVehicle.mockResolvedValue({
      id: VALID_UUID,
      name: 'Polestar 2',
      connectorType: 'Type 2',
      minPowerKw: 7.4,
    });

    const res = await request(app)
      .post('/api/users/me/vehicles')
      .set(AUTH)
      .send({ name: 'Polestar 2', connectorType: 'Type 2', minPowerKw: 7.4 });

    expect(res.status).toBe(201);
    expect(res.body.vehicle.name).toBe('Polestar 2');
    expect(res.body.vehicle.minPowerKw).toBe(7.4);
    expect(mockDb.createVehicle).toHaveBeenCalledWith('user-1', {
      name: 'Polestar 2',
      connectorType: 'Type 2',
      minPowerKw: 7.4,
    });

    const missingNameRes = await request(app)
      .post('/api/users/me/vehicles')
      .set(AUTH)
      .send({ connectorType: 'Type 2', minPowerKw: 7.4 });

    expect(missingNameRes.status).toBe(400);
  });

  it('PATCH /api/users/me/vehicles/:id updates a vehicle or returns 404/400', async () => {
    mockDb.updateVehicle
      .mockResolvedValueOnce({ id: VALID_UUID, name: 'Polestar 2', connectorType: 'CCS', minPowerKw: 150 })
      .mockResolvedValueOnce(null);

    const okRes = await request(app)
      .patch(`/api/users/me/vehicles/${VALID_UUID}`)
      .set(AUTH)
      .send({ name: 'Polestar 2', minPowerKw: 150 });
    expect(okRes.status).toBe(200);

    const missingRes = await request(app)
      .patch(`/api/users/me/vehicles/${VALID_UUID}`)
      .set(AUTH)
      .send({ minPowerKw: 50 });
    expect(missingRes.status).toBe(404);

    const emptyRes = await request(app)
      .patch(`/api/users/me/vehicles/${VALID_UUID}`)
      .set(AUTH)
      .send({});
    expect(emptyRes.status).toBe(400);
  });

  it('DELETE /api/users/me/vehicles/:id validates UUID and deletes', async () => {
    mockDb.deleteVehicle.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    expect((await request(app).delete('/api/users/me/vehicles/bad-id').set(AUTH)).status).toBe(400);
    expect((await request(app).delete(`/api/users/me/vehicles/${VALID_UUID}`).set(AUTH)).status).toBe(204);
    expect((await request(app).delete(`/api/users/me/vehicles/${VALID_UUID}`).set(AUTH)).status).toBe(404);
  });

  it('GET /api/users/me/favourites returns favourite chargers', async () => {
    mockDb.listFavourites.mockResolvedValue([{ id: VALID_UUID, chargerId: 'SWE_00001' }]);

    const res = await request(app).get('/api/users/me/favourites').set(AUTH);
    expect(res.status).toBe(200);
    expect(res.body.favourites[0].chargerId).toBe('SWE_00001');
  });

  it('POST /api/users/me/favourites validates NOBIL International_id format', async () => {
    mockDb.addFavourite.mockResolvedValue({ id: VALID_UUID, chargerId: 'SWE_00001' });

    const okRes = await request(app)
      .post('/api/users/me/favourites')
      .set(AUTH)
      .send({ chargerId: 'swe_00001' });
    expect(okRes.status).toBe(201);
    expect(mockDb.addFavourite).toHaveBeenCalledWith('user-1', 'SWE_00001');

    const badRes = await request(app)
      .post('/api/users/me/favourites')
      .set(AUTH)
      .send({ chargerId: 'invalid-id' });
    expect(badRes.status).toBe(400);
  });

  it('DELETE /api/users/me/favourites/:chargerId validates format and removes', async () => {
    mockDb.removeFavourite.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    expect((await request(app).delete('/api/users/me/favourites/bad').set(AUTH)).status).toBe(400);
    expect((await request(app).delete('/api/users/me/favourites/SWE_00001').set(AUTH)).status).toBe(204);
    expect((await request(app).delete('/api/users/me/favourites/SWE_00001').set(AUTH)).status).toBe(404);
  });

  it('DELETE /api/users/me deletes the user and returns 204', async () => {
    mockDb.deleteUser.mockResolvedValue(true);

    const res = await request(app).delete('/api/users/me').set(AUTH);
    expect(res.status).toBe(204);
    expect(mockDb.deleteUser).toHaveBeenCalledWith('user-1');
  });

  it('GET /api/users/me returns 503 when PostgreSQL is unavailable', async () => {
    const err = new Error('Connection refused');
    err.code = 'ECONNREFUSED';
    mockDb.findOrCreateUser.mockRejectedValueOnce(err);

    const res = await request(app).get('/api/users/me').set(AUTH);
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/unavailable/i);
  });

});
