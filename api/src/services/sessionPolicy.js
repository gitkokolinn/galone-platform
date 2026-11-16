import jwt from 'jsonwebtoken';

export const SESSION_MAX_AGE = 365 * 24 * 60 * 60;
export const SESSION_TOKEN_EXPIRY = '365d';

// Call only AFTER signature, expiration, account and revocation checks pass.
// Keep the original login time: ordinary requests never slide the expiry forward.
export function upgradeLegacySession(identity, secret, now = Math.floor(Date.now() / 1000)) {
  if (!identity || !Number.isInteger(identity.iat) || !Number.isInteger(identity.exp) ||
      identity.exp <= now || identity.exp - identity.iat >= SESSION_MAX_AGE) return null;
  const next = {...identity, exp: identity.iat + SESSION_MAX_AGE};
  if (next.exp <= now) return null;
  return {
    identity: next,
    token: jwt.sign(next, secret, {algorithm: 'HS256'}),
    maxAge: next.exp - now,
  };
}
