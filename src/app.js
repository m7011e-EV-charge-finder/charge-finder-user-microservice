import express from 'express';
import fs from 'node:fs';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { findOrCreateUser } from './db/postgres.js';
import { requireAuth } from './middleware/auth.js';

const app = express();
app.use(express.json());

const openApiSpec = YAML.parse(fs.readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8'));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'user-service' });
});

app.get('/api/users/openapi.json', (_req, res) => {
  res.status(200).json(openApiSpec);
});

app.use('/api/users/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.get('/api/users/me', requireAuth, async (req, res) => {
  const user = await findOrCreateUser(req.user.sub);
  res.status(200).json({ user });
});

app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  console.error('Unhandled error:', err.message);
  return res.status(500).json({ error: 'Internal server error' });
});

export default app;
