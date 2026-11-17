import jwt from 'jsonwebtoken';
import {SESSION_SIGN_OPTIONS} from './sessionPolicy.js';

// Player logins are permanent, including signed tokens from the former timed
// policy. Callers must still check the account's persisted auth_version.
export function verifyUserSession(token, secret, options = {}) {
  const identity = jwt.verify(token, secret, {...options, algorithms:['HS256'], ignoreExpiration:true});
  if (!identity || typeof identity !== 'object' ||
      !/^[1-9]\d*$/.test(String(identity.user_id)) || !Number.isSafeInteger(Number(identity.user_id)) ||
      (identity.exp !== undefined && !Number.isInteger(identity.exp)) ||
      (identity.iat !== undefined && !Number.isInteger(identity.iat))) {
    throw new jwt.JsonWebTokenError('Invalid player session');
  }
  return identity;
}

// Only call after signature, account and revocation checks have succeeded.
export function upgradeUserSession(identity, secret) {
  if (identity.exp === undefined) return null;
  const {exp, ...claims} = identity;
  const token = jwt.sign(claims, secret, SESSION_SIGN_OPTIONS);
  return {token, identity:jwt.decode(token)};
}
