# Charge Finder — User Microservice

Node.js / Express 5 microservice that manages authenticated user preferences, saved EV vehicles, and favourite NOBIL charging stations in **PostgreSQL** using **Drizzle ORM**, with JWT verification via Keycloak JWKS.

## API Documentation

- **OpenAPI 3.0 Spec:** [`openapi.yaml`](./openapi.yaml)
- **Live Swagger UI:** https://group-12-m7011e-ltu.se/api/users/docs (local: `http://localhost:3001/api/users/docs`)
- **Raw OpenAPI JSON:** https://group-12-m7011e-ltu.se/api/users/openapi.json

### Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Service health check (`200`) |
| `GET` | `/api/users/me` | Bearer JWT | Get or create the signed-in user profile (`200`, `401`, `403`, `503`) |
| `PATCH` | `/api/users/me` | Bearer JWT | Update `preferredPayment` (`200`, `400`, `401`, `403`, `503`) |
| `DELETE` | `/api/users/me` | Bearer JWT | Permanently delete user profile, vehicles, and favourites (`204`, `401`, `403`, `503`) |
| `GET` | `/api/users/me/vehicles` | Bearer JWT | List saved vehicles for the signed-in user (`200`, `401`, `403`, `503`) |
| `POST` | `/api/users/me/vehicles` | Bearer JWT | Create a saved vehicle (`201`, `400`, `401`, `403`, `503`) |
| `PATCH` | `/api/users/me/vehicles/:id` | Bearer JWT | Update an owned vehicle (`200`, `400`, `401`, `403`, `404`, `503`) |
| `DELETE` | `/api/users/me/vehicles/:id` | Bearer JWT | Delete an owned vehicle (`204`, `400`, `401`, `403`, `404`, `503`) |
| `GET` | `/api/users/me/favourites` | Bearer JWT | List favourite stations (`200`, `401`, `403`, `503`) |
| `POST` | `/api/users/me/favourites` | Bearer JWT | Add a favourite station by NOBIL ID (`201`, `400`, `401`, `403`, `503`) |
| `DELETE` | `/api/users/me/favourites/:chargerId` | Bearer JWT | Remove a favourite station (`204`, `400`, `401`, `403`, `404`, `503`) |

## Database Design & Justification

- **Why PostgreSQL + Drizzle ORM:** User profiles, vehicles, and favourites are relational records with strict foreign-key ownership and cascading deletion (`ON DELETE CASCADE` from `users.id`). Drizzle migrations (`drizzle/`) run at startup via `connectPostgres()`.
- **Schema (`src/db/schema.js`):**
  - `users`: `id` (PK, Keycloak `sub` — no email or name stored), `preferred_payment`, `created_at`.
  - `vehicles`: `id` (UUID PK), `user_id` (FK -> `users.id`, cascade delete), `name`, `connector_type`, `min_power_kw`, `created_at`.
  - `favourite_chargers`: `id` (UUID PK), `user_id` (FK -> `users.id`, cascade delete), `charger_id` (NOBIL ID, e.g. `SWE_00001`), `created_at`, unique index on `(user_id, charger_id)`.

## Security — Auth, Authorization & SQL Injection Prevention

- **JWT & Role Verification (`src/middleware/auth.js`):** Verifies bearer tokens against Keycloak's JWKS and issuer, then checks `realm_access.roles` for `KEYCLOAK_REQUIRED_ROLE` (default `default-roles-charge-finder`), returning `401` for missing/invalid tokens and `403` for insufficient roles.
- **Ownership-Based Authorization:** All repository helpers in `src/db/postgres.js` scope reads, updates, and deletes to `req.user.sub` (e.g. `and(eq(vehicles.id, vehicleId), eq(vehicles.userId, userId))`).
- **SQL Injection Prevention:** Queries are constructed with Drizzle ORM operators (`eq`, `and`, `desc`, typed `.values()` / `.set()`) over `pg` parameterized statements rather than string concatenation. Route handlers also validate UUIDs, NOBIL IDs (`/^[A-Z]{3}_\d+$/`), string lengths, numeric bounds (`0–1000` kW), and malformed JSON (`400`).

## Coverage Report

Backend code coverage was done using automated testing and exceeded the minimum requirement of 50% code coverage for the backend microservices.

File            | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
----------------|---------|----------|---------|---------|---------------------------------------
All files       |      90 |       79 |     100 |   90.75 |
 src            |   88.67 |    77.27 |     100 |   89.52 |
  app.js        |   88.23 |    72.22 |     100 |    89.1 | 83,86,101,109,114-117,121,196,203-204
  config.js     |     100 |      100 |     100 |     100 |
 src/middleware |     100 |    91.66 |     100 |     100 |
  auth.js       |     100 |    91.66 |     100 |     100 | 16

## Local Development & Testing

```bash
docker compose -f ../charge-finder-infra/local/docker-compose.yml up -d
npm ci
npm test
npm start
```
