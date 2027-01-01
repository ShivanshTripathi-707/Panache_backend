/**
 * middleware/rateLimiter.js
 * Brute-force protection.
 *  - guard/fail/reset : 3 wrong logins, then a 30 minute lock (stored in MongoDB, shared by all servers)
 *  - apiLimiter       : general per-IP limit for the whole API
 *  - queryLimiter     : limit for the public Query form
 */
import rateLimit from 'express-rate-limit';
import LoginAttempt from '../models/LoginAttempt.js';

const LOCK_MS = 30 * 60 * 1000;
const LOCK_MESSAGE = 'Too many failed attempts. Login is locked for 30 minutes.';

/**
 * Runs BEFORE a login controller. Blocks the request if this identity is locked.
 * scope = which login ("faculty_login"); key = body field that identifies the user ('email'), or 'ip'.
 */
export const guard = (scope, key = 'email') => async (req, res, next) => {
  try {
    // 'ip' is never read from the body, otherwise a client could dodge the lock by sending its own value
    const who = String((key !== 'ip' && req.body?.[key]) || req.ip).toLowerCase();
    const identifier = `${scope}:${who}`;
    const record = await LoginAttempt.findOne({ identifier }).lean();

    if (record?.lockedUntil && record.lockedUntil > new Date()) {
      return res.status(429).json({ message: LOCK_MESSAGE, remainingAttempts: 0, lockedUntil: record.lockedUntil });
    }

    req.attemptId = identifier;
    // an expired lock starts counting from zero again
    req.attempts = record && !record.lockedUntil ? record.attempts : 0;
    next();
  } catch (e) {
    next(e);
  }
};

/** Called by a login controller when the login failed: counts the attempt and replies. */
export const fail = async (req, res, message = 'Invalid credentials') => {
  const attempts = req.attempts + 1;
  const locked = attempts >= 3;
  const expires = new Date(Date.now() + LOCK_MS);

  await LoginAttempt.updateOne(
    { identifier: req.attemptId },
    { attempts, lockedUntil: locked ? expires : null, expiresAt: expires },
    { upsert: true },
  );

  res.status(locked ? 429 : 401).json({
    message: locked ? LOCK_MESSAGE : message,
    remainingAttempts: Math.max(0, 3 - attempts),
    ...(locked && { lockedUntil: expires }),
  });
};

/** Called after a successful login: forgets earlier failures. */
export const reset = async (req) => {
  if (req.attempts) await LoginAttempt.deleteOne({ identifier: req.attemptId });
};

/** 300 requests / minute / IP for the whole API. */
export const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please slow down and try again in a minute.' },
});

/** 5 successful query submissions per 15 minutes per IP (mistakes in the form are not counted). */
export const queryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipFailedRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many queries from this device. Please try again after some time.' },
});
