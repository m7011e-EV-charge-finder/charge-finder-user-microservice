import express from 'express';
import fs from 'node:fs';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import {
  addFavourite,
  createVehicle,
  deleteVehicle,
  findOrCreateUser,
  listFavourites,
  listVehicles,
  removeFavourite,
  updateUserPreferences,
  updateVehicle,
  deleteUser,
} from './db/postgres.js';
import { requireAuth } from './middleware/auth.js';

const app = express();
app.use(express.json());

const openApiSpec = YAML.parse(fs.readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8'));

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOBIL_ID_REGEX = /^[A-Z]{3}_\d+$/;

function isValidShortText(value, maxLen = 50) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLen;
}

function isValidPowerKw(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000;
}

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'user-service' });
});

app.get('/api/users/openapi.json', (_req, res) => {
  res.status(200).json(openApiSpec);
});

app.use('/api/users/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

// User profile & preferences
app.get('/api/users/me', requireAuth, async (req, res) => {
  const user = await findOrCreateUser(req.user.sub);
  res.status(200).json({ user });
});

app.patch('/api/users/me', requireAuth, async (req, res) => {
  const { preferredPayment } = req.body ?? {};
  if (preferredPayment !== null && !isValidShortText(preferredPayment, 50)) {
    return res.status(400).json({
      error: 'preferredPayment must be null or a non-empty string (max 50 chars)',
    });
  }

  const normalized = preferredPayment === null ? null : preferredPayment.trim();
  const user = await updateUserPreferences(req.user.sub, normalized);
  return res.status(200).json({ user });
});

app.delete('/api/users/me', requireAuth, async (req, res) => {
  await deleteUser(req.user.sub);
  return res.status(204).send();
});

// Saved vehicles
app.get('/api/users/me/vehicles', requireAuth, async (req, res) => {
  const vehicles = await listVehicles(req.user.sub);
  res.status(200).json({ vehicles });
});

app.post('/api/users/me/vehicles', requireAuth, async (req, res) => {
  const { name = null, connectorType, minPowerKw = 0 } = req.body ?? {};

  if (!isValidShortText(name, 100)) {
    return res.status(400).json({ error: 'name must be a non-empty string (max 100 chars)' });
  }

  if (!isValidShortText(connectorType, 50)) {
    return res.status(400).json({ error: 'connectorType must be a non-empty string (max 50 chars)' });
  }
  if (!isValidPowerKw(minPowerKw)) {
    return res.status(400).json({ error: 'minPowerKw must be a number between 0 and 1000' });
  }

  await findOrCreateUser(req.user.sub);
  const vehicle = await createVehicle(req.user.sub, {
    name: name.trim(),
    connectorType: connectorType.trim(),
    minPowerKw,
  });
  return res.status(201).json({ vehicle });
});

app.patch('/api/users/me/vehicles/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ error: 'Invalid vehicle id' });
  }

  const body = req.body ?? {};
  const updates = {};

  if ('name' in body) {
    if (!isValidShortText(body.name, 100)) {
      return res.status(400).json({ error: 'name must be a non-empty string (max 100 chars)' });
    }
    updates.name = body.name === null ? null : body.name.trim();
  }
  if ('connectorType' in body) {
    if (!isValidShortText(body.connectorType, 50)) {
      return res.status(400).json({ error: 'connectorType must be a non-empty string (max 50 chars)' });
    }
    updates.connectorType = body.connectorType.trim();
  }
  if ('minPowerKw' in body) {
    if (!isValidPowerKw(body.minPowerKw)) {
      return res.status(400).json({ error: 'minPowerKw must be a number between 0 and 1000' });
    }
    updates.minPowerKw = body.minPowerKw;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'Provide at least one field to update' });
  }

  const vehicle = await updateVehicle(req.user.sub, id, updates);
  if (!vehicle) {
    return res.status(404).json({ error: 'Vehicle not found' });
  }
  return res.status(200).json({ vehicle });
});

app.delete('/api/users/me/vehicles/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({ error: 'Invalid vehicle id' });
  }

  const deleted = await deleteVehicle(req.user.sub, id);
  if (!deleted) {
    return res.status(404).json({ error: 'Vehicle not found' });
  }
  return res.status(204).send();
});

// Favourite chargers (linked to NOBIL / MongoDB via International_id, e.g. SWE_00001)
app.get('/api/users/me/favourites', requireAuth, async (req, res) => {
  const favourites = await listFavourites(req.user.sub);
  res.status(200).json({ favourites });
});

app.post('/api/users/me/favourites', requireAuth, async (req, res) => {
  const { chargerId } = req.body ?? {};
  const normalized = typeof chargerId === 'string' ? chargerId.trim().toUpperCase() : '';
  if (!NOBIL_ID_REGEX.test(normalized)) {
    return res.status(400).json({
      error: 'chargerId must match NOBIL international ID format (e.g. SWE_00001)',
    });
  }

  await findOrCreateUser(req.user.sub);
  const favourite = await addFavourite(req.user.sub, normalized);
  return res.status(201).json({ favourite });
});

app.delete('/api/users/me/favourites/:chargerId', requireAuth, async (req, res) => {
  const chargerId = (req.params.chargerId || '').trim().toUpperCase();
  if (!NOBIL_ID_REGEX.test(chargerId)) {
    return res.status(400).json({
      error: 'chargerId must match NOBIL international ID format (e.g. SWE_00001)',
    });
  }

  const deleted = await removeFavourite(req.user.sub, chargerId);
  if (!deleted) {
    return res.status(404).json({ error: 'Favourite charger not found' });
  }
  return res.status(204).send();
});

const DB_UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  '57P01', // admin_shutdown
  '57P03', // cannot_connect_now
]);

app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  const code = err.code || err.cause?.code;
  if (DB_UNAVAILABLE_CODES.has(code)) {
    console.error('Database unavailable:', err.message);
    return res.status(503).json({ error: 'Database unavailable, please try again later' });
  }
  console.error('Unhandled error:', err.message);
  return res.status(500).json({ error: 'Internal server error' });
});

export default app;
