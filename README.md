# Charge Finder — User Microservice

Node.js / Express 5 microservice that manages authenticated user preferences, saved EV vehicles, and favourite NOBIL charging stations in **PostgreSQL** using **Drizzle ORM**, with JWT verification via Keycloak JWKS[cite: 28].

## API Documentation

- **OpenAPI 3.0 Spec:** [`openapi.yaml`](./openapi.yaml)[cite: 28]
- **Live Swagger UI:** https://group-12-m7011e-ltu.se/api/users/docs (local: `http://localhost:3001/api/users/docs`)[cite: 28]
- **Raw OpenAPI JSON:** https://group-12-m7011e-ltu.se/api/users/openapi.json[cite: 28]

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
| `DELETE` | `/api/users/me/favourites/:chargerId` | Bearer JWT | Remove a favourite station (`204`, `400`, `401`, `403`, `404`, `503`)[cite: 28] |

## Database Design & Justification

- **Why PostgreSQL + Drizzle ORM:** User profiles, vehicles, and favourites are relational records with strict foreign-key ownership and cascading deletion (`ON DELETE CASCADE` from `users.id`). Drizzle migrations (`drizzle/`) run at startup via `connectPostgres()`[cite: 28].
- **Schema (`src/db/schema.js`):**
  - `users`: `id` (PK, Keycloak `sub` — no email or name stored), `preferred_payment`, `created_at`[cite: 28].
  - `vehicles`: `id` (UUID PK), `user_id` (FK -> `users.id`, cascade delete), `name`, `connector_type`, `min_power_kw`, `created_at`[cite: 28].
  - `favourite_chargers`: `id` (UUID PK), `user_id` (FK -> `users.id`, cascade delete), `charger_id` (NOBIL ID, e.g. `SWE_00001`), `created_at`, unique index on `(user_id, charger_id)`[cite: 28].

## Security — Auth, Authorization & SQL Injection Prevention

- **JWT & Role Verification (`src/middleware/auth.js`):** Verifies bearer tokens against Keycloak's JWKS and issuer, then checks `realm_access.roles` for `KEYCLOAK_REQUIRED_ROLE` (default `default-roles-charge-finder`), returning `401` for missing/invalid tokens and `403` for insufficient roles[cite: 28].
- **Ownership-Based Authorization:** All repository helpers in `src/db/postgres.js` scope reads, updates, and deletes to `req.user.sub` (e.g. `and(eq(vehicles.id, vehicleId), eq(vehicles.userId, userId))`)[cite: 28].
- **SQL Injection Prevention:** Queries are constructed with Drizzle ORM operators (`eq`, `and`, `desc`, typed `.values()` / `.set()`) over `pg` parameterized statements rather than string concatenation[cite: 28]. Route handlers also validate UUIDs, NOBIL IDs (`/^[A-Z]{3}_\d+$/`), string lengths, numeric bounds (`0–1000` kW), and malformed JSON (`400`)[cite: 28].

## Local Development & Testing

```bash
docker compose -f ../charge-finder-infra/local/docker-compose.yml up -d
npm ci
npm test
npm start
