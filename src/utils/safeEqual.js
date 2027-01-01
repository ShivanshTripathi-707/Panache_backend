/**
 * utils/safeEqual.js
 * Compares two secrets in constant time (prevents timing attacks on passwords / keys).
 */
import crypto from 'crypto';

export default (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
