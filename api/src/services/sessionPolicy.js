import jwt from 'jsonwebtoken';

// Browsers limit persistent cookie lifetimes; refresh this on authenticated use.
// Login tokens themselves have no time limit and remain subject to DB revocation.
export const SESSION_MAX_AGE = 365 * 24 * 60 * 60;
export const SESSION_SIGN_OPTIONS = Object.freeze({algorithm: 'HS256'});
export const sessionExpiresAt = identity => identity.exp === undefined ? Infinity : identity.exp * 1000;

// Call only after signature, existing expiry, account and revocation checks pass.
export function upgradeLegacySession(identity, secret, now = Math.floor(Date.now() / 1000)) {
  if (!identity || !Number.isInteger(identity.iat) || !Number.isInteger(identity.exp) || identity.exp <= now) return null;
  const {exp, ...next} = identity;
  return {identity: next, token: jwt.sign(next, secret, SESSION_SIGN_OPTIONS), maxAge: SESSION_MAX_AGE};
}
