/** One login for the Team and Attendance panels: fixed ID + password, or a permitted faculty email + password. */
import bcrypt from 'bcryptjs';
import Faculty from '../models/Faculty.js';
import safeEqual from '../utils/safeEqual.js';
import wrap from '../utils/wrap.js';
import audit from '../utils/audit.js';
import { sign } from '../middleware/auth.js';
import { fail, reset } from '../middleware/rateLimiter.js';

export default ({ role, permission, module, fixed }) => wrap(async (req, res) => {
  const body = req.body || {};
  const done = async (payload, actor) => {
    await reset(req);
    sign(res, { role, ...payload });
    audit(req, { module, action: 'LOGIN', targetType: 'Panel', targetLabel: `${role.toUpperCase()} PANEL` }, actor);
    res.json({ ok: true });
  };

  if (body.email === undefined) {
    const { id, password } = fixed();
    if (!id || !password || !safeEqual(body.id || '', id) || !safeEqual(body.password || '', password)) {
      return fail(req, res, 'Incorrect ID or password.');
    }
    return done({ by: id }, { actorRole: role, actorName: id });
  }

  const email = String(body.email || '').toLowerCase().trim();
  const password = String(body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Please enter your college email ID and password.' });

  const faculty = await Faculty.findOne({ email }, 'name passwordHash isActive permissions department').lean();
  if (!faculty || !(await bcrypt.compare(password, faculty.passwordHash))) return fail(req, res, 'Either email or password is wrong. Please check and try again.');
  if (faculty.isActive === false) return res.status(403).json({ message: 'Your account has been deactivated. Please contact the student council.' });
  if (!faculty.permissions?.[permission]) return res.status(403).json({ message: 'You do not have access to this panel. Please contact the admin.' });

  return done({ by: faculty.name, fid: faculty._id }, { actorRole: 'faculty', actorId: String(faculty._id), actorName: faculty.name, actorDepartmentId: faculty.department });
});
