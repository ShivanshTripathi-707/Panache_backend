/** POST /faculty/login : college email + password. Every failure has its own clear message. */
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import wrap from '../../utils/wrap.js';
import Faculty from '../../models/Faculty.js';
import PendingFaculty from '../../models/PendingFaculty.js';
import { sign, session, FACULTY_TTL } from '../../middleware/auth.js';
import { fail, reset } from '../../middleware/rateLimiter.js';
import audit from '../../utils/audit.js';

const HELP = 'Please contact the student council.';

export const login = wrap(async (req, res) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  const password = String(req.body?.password || '');

  if (!email || !password) return res.status(400).json({ message: 'Please enter your college email ID and password.' });

  const faculty = await Faculty.findOne({ email }, 'name passwordHash isActive department')
    .populate('department', 'facultyLoginAllowed')
    .lean();

  // No account. (The extra query below only runs on this failure path.)
  if (!faculty) {
    const waiting = await PendingFaculty.exists({ email });
    return fail(
      req,
      res,
      waiting
        ? 'Your details are received but waiting for admin approval. You will get an email once you are added.'
        : `Account not found. You have not been added to the system yet. ${HELP}`,
    );
  }

  // The email exists but we never say which field is wrong
  if (!(await bcrypt.compare(password, faculty.passwordHash))) {
    return fail(req, res, 'Either email or password is wrong. Please check and try again.');
  }

  if (faculty.isActive === false) return res.status(403).json({ message: `Your account has been deactivated. ${HELP}` });
  if (!faculty.department) return res.status(403).json({ message: `Your department is not set up yet. ${HELP}` });
  if (!faculty.department.facultyLoginAllowed) {
    return res.status(403).json({ message: `Login is currently not allowed for your department. ${HELP}` });
  }

  // One device at a time: this single atomic update succeeds only when no other session is alive
  const now = new Date();
  const sid = crypto.randomUUID();
  const mine = session(req, 'faculty')?.sid;
  const claimed = await Faculty.updateOne(
    { _id: faculty._id, $or: [{ activeSessionId: null }, { sessionExpiresAt: { $lte: now } }, ...(mine ? [{ activeSessionId: mine }] : [])] },
    {
      activeSessionId: sid,
      sessionCreatedAt: now,
      sessionExpiresAt: new Date(now.getTime() + FACULTY_TTL),
      deviceLabel: String(req.get('user-agent') || 'Unknown device').slice(0, 160),
    },
  );
  if (!claimed.matchedCount) {
    return res.status(409).json({ message: `This account is already logged in on another device. Log out there first. ${HELP}` });
  }

  await reset(req);
  sign(res, { role: 'faculty', id: faculty._id, sid });
  audit(req, { module: 'FACULTY', action: 'LOGIN', targetType: 'Panel', targetLabel: 'FACULTY PANEL' },
    { actorRole: 'faculty', actorId: String(faculty._id), actorName: faculty.name, actorDepartmentId: faculty.department._id });
  res.json({ name: faculty.name });
});
