const keycloakUrl = process.env.KEYCLOAK_URL || 'http://localhost:8080';
const realm = process.env.KEYCLOAK_REALM || 'charge-finder';
const issuer = `${keycloakUrl}/realms/${realm}`;

export const config = {
  port: Number(process.env.PORT) || 3000,
  postgres: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT) || 5432,
    user: process.env.POSTGRES_USER || 'local_admin',
    password: process.env.POSTGRES_PASSWORD || 'local_password',
    database: process.env.POSTGRES_DB || 'chargefinder',
  },
  keycloak: {
    issuer,
    jwksUrl: `${issuer}/protocol/openid-connect/certs`,
  },
};
