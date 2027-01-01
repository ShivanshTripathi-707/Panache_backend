/**
 * POST /leaderboard/login
 * Two ways in: a faculty college email + password (needs leaderboard access from the admin),
 * OR the fixed panel ID + password from .env.
 */
import bcrypt from 'bcryptjs';
import wrap from '../../utils/wrap.js';
import env from '../../config/env.js';
import Faculty from '../../models/Faculty.js';
import safeEqual from '../../utils/safeEqual.js';
import audit from '../../utils/audit.js';
import { sign } from '../../middleware/auth.js';
import { fail, reset } from '../../middleware/rateLimiter.js';

const LOGIN = { module: 'LEADERBOARD', action: 'LOGIN', targetType: 'Panel', targetLabel: 'LEADERBOARD PANEL' };

export const login = wrap(async (req, res) => {
  const body = req.body || {};

  // --- fixed ID + password ---
  if (body.id !== undefined && body.email === undefined) {
    const ok = env.lb.id && safeEqual(body.id || '', env.lb.id) && safeEqual(body.password || '', env.lb.password || '');
    if (!ok) return fail(req, res, 'Incorrect ID or password.');

    await reset(req);
    sign(res, { role: 'leaderboard', by: 'Fixed ID' });
    audit(req, LOGIN, { actorRole: 'leaderboard', actorName: env.lb.id });
    return res.json({ ok: true });
  }

  // --- faculty email + password ---
  const email = String(body.email || '').toLowerCase().trim();
  const password = String(body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Please enter your college email ID and password.' });

  const faculty = await Faculty.findOne({ email }, 'name passwordHash isActive canAccessLeaderboard').lean();
  if (!faculty) return fail(req, res, 'Account not found. You have not been added to the system yet. Please contact the student council.');
  if (!(await bcrypt.compare(password, faculty.passwordHash))) return fail(req, res, 'Either email or password is wrong. Please check and try again.');
  if (faculty.isActive === false) return res.status(403).json({ message: 'Your account has been deactivated. Please contact the student council.' });
  if (!faculty.canAccessLeaderboard) return res.status(403).json({ message: 'You do not have access to the leaderboard panel. Please contact the admin.' });

  await reset(req);
  sign(res, { role: 'leaderboard', by: faculty.name, fid: faculty._id });
  audit(req, LOGIN, { actorRole: 'faculty', actorId: String(faculty._id), actorName: faculty.name });
  res.json({ name: faculty.name });
});
