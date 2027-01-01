/**
 * middleware/auth.js
 * Each role has its OWN cookie, so logging in to one portal never logs you out of another.
 * The cookie holds an encrypted + signed token (utils/tokenCrypto.js).
 */
import env from '../config/env.js';
import { issueToken, readToken } from '../utils/tokenCrypto.js';

export const HOUR = 60 * 60 * 1000;
export const FACULTY_TTL = 12 * HOUR;
export const ROLES = ['admin', 'faculty', 'student', 'team', 'leaderboard', 'attendance', 'monitor'];
const TTL_HOURS = { student: 24 * 30 };   // students stay signed in for 30 days

export const cookieName = (role) => `token_${role}`;

export const sign = (res, payload) => {
  const hours = TTL_HOURS[payload.role] || 12;
  return res.cookie(cookieName(payload.role), issueToken(payload, `${hours}h`), {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.prod,
    maxAge: hours * HOUR,
  });
};

/** The payload of this role's cookie, or null. */
export const session = (req, role) => {
  try {
    const user = readToken(req.cookies[cookieName(role)]);
    return user.role === role ? user : null;
  } catch {
    return null;
  }
};

export const EXPIRED = { message: 'Your session has expired or you are not logged in. Please log in again.' };

export const auth = (role) => (req, res, next) => {
  req.user = session(req, role);
  return req.user ? next() : res.status(401).json(EXPIRED);
};
