/**
 * utils/tokenCrypto.js
 * The login cookie is protected twice:
 *   1. SIGNED  : a JWT (HS256) so the contents cannot be changed without the secret
 *   2. ENCRYPTED: the whole JWT is then encrypted with AES-256-GCM, so nobody can even READ the role / id inside it
 * The cookie value is therefore random-looking text. Any change to it makes decryption fail.
 * Set TOKEN_ENCRYPTION_KEY in .env to use a key different from JWT_SECRET (recommended).
 */
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';

// 32-byte key stretched from the secret (done once when the server starts)
const KEY = crypto.scryptSync(env.tokenKey || env.jwt, 'panache-login-cookie-v1', 32);

const IV_BYTES = 12;
const TAG_BYTES = 16;

/** text -> base64url( iv + authTag + encrypted ) */
const seal = (text) => {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
};

/** Reverse of seal(). Throws when the value was changed or is not ours. */
const open = (value) => {
  const raw = Buffer.from(String(value), 'base64url');
  if (raw.length <= IV_BYTES + TAG_BYTES) throw new Error('invalid token');

  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, raw.subarray(0, IV_BYTES));
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
};

/** payload -> encrypted, signed token for the cookie. */
export const issueToken = (payload, expiresIn = '12h') => seal(jwt.sign(payload, env.jwt, { algorithm: 'HS256', expiresIn }));

/** cookie value -> payload. Throws when it is missing, changed, forged, or expired. */
export const readToken = (value) => jwt.verify(open(value), env.jwt, { algorithms: ['HS256'] });
