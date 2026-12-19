import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '../config.js';

const jwks = createRemoteJWKSet(new URL(config.keycloak.jwksUrl));

const REQUIRED_ROLE = process.env.KEYCLOAK_REQUIRED_ROLE || 'default-roles-charge-finder';

export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing bearer token' });
  }

  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: config.keycloak.issuer });
    const roles = payload.realm_access?.roles ?? [];
    if (!roles.includes(REQUIRED_ROLE)) {
      return res.status(403).json({ error: 'Insufficient role' });
    }
    req.user = payload;
  } catch (err) {
    console.warn('Token verification failed:', err.message);
    return res.status(401).json({ error: 'Invalid token' });
  }
  return next();
}
