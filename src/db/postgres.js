import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, desc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { config } from '../config.js';
import * as schema from './schema.js';
import { favouriteChargers, users, vehicles } from './schema.js';

const MIGRATIONS_FOLDER = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../drizzle'
);

let pool;
let db;

export async function connectPostgres() {
  pool = new pg.Pool(config.postgres);
  pool.on('error', (err) => console.error('PostgreSQL error:', err.message));
  db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
}

export async function findOrCreateUser(id) {
  const [user] = await db
    .insert(users)
    .values({ id })
    .onConflictDoUpdate({ target: users.id, set: { id } })
    .returning();
  return user;
}

export async function updateUserPreferences(id, preferredPayment) {
  const [user] = await db
    .insert(users)
    .values({ id, preferredPayment })
    .onConflictDoUpdate({ target: users.id, set: { preferredPayment } })
    .returning();
  return user;
}

export async function deleteUser(id) {
  const deleted = await db
    .delete(users)
    .where(eq(users.id, id))
    .returning({ id: users.id });
  return deleted.length > 0;
}

export async function listVehicles(userId) {
  return await db
    .select({
      id: vehicles.id,
      name: vehicles.name,
      connectorType: vehicles.connectorType,
      minPowerKw: vehicles.minPowerKw,
      createdAt: vehicles.createdAt,
    })
    .from(vehicles)
    .where(eq(vehicles.userId, userId))
    .orderBy(desc(vehicles.createdAt));
}

export async function createVehicle(userId, { name, connectorType, minPowerKw }) {
  const [vehicle] = await db
    .insert(vehicles)
    .values({ userId, name, connectorType, minPowerKw })
    .returning({
      id: vehicles.id,
      name: vehicles.name,
      connectorType: vehicles.connectorType,
      minPowerKw: vehicles.minPowerKw,
      createdAt: vehicles.createdAt,
    });
  return vehicle;
}

export async function updateVehicle(userId, vehicleId, updates) {
  const [vehicle] = await db
    .update(vehicles)
    .set(updates)
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.userId, userId)))
    .returning({
      id: vehicles.id,
      name: vehicles.name,
      connectorType: vehicles.connectorType,
      minPowerKw: vehicles.minPowerKw,
      createdAt: vehicles.createdAt,
    });
  return vehicle ?? null;
}

export async function deleteVehicle(userId, vehicleId) {
  const deleted = await db
    .delete(vehicles)
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.userId, userId)))
    .returning({ id: vehicles.id });
  return deleted.length > 0;
}

export async function listFavourites(userId) {
  return await db
    .select({
      id: favouriteChargers.id,
      chargerId: favouriteChargers.chargerId,
      createdAt: favouriteChargers.createdAt,
    })
    .from(favouriteChargers)
    .where(eq(favouriteChargers.userId, userId))
    .orderBy(desc(favouriteChargers.createdAt));
}

export async function addFavourite(userId, chargerId) {
  const [favourite] = await db
    .insert(favouriteChargers)
    .values({ userId, chargerId })
    .onConflictDoUpdate({
      target: [favouriteChargers.userId, favouriteChargers.chargerId],
      set: { chargerId },
    })
    .returning({
      id: favouriteChargers.id,
      chargerId: favouriteChargers.chargerId,
      createdAt: favouriteChargers.createdAt,
    });
  return favourite;
}

export async function removeFavourite(userId, chargerId) {
  const deleted = await db
    .delete(favouriteChargers)
    .where(and(eq(favouriteChargers.userId, userId), eq(favouriteChargers.chargerId, chargerId)))
    .returning({ id: favouriteChargers.id });
  return deleted.length > 0;
}

export async function closePostgres() {
  await pool?.end();
}
