import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.js',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT) || 5432,
    user: process.env.POSTGRES_USER || 'local_admin',
    password: process.env.POSTGRES_PASSWORD || 'local_password',
    database: process.env.POSTGRES_DB || 'chargefinder',
    ssl: false,
  },
});
