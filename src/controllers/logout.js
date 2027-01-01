/** POST /logout?role=faculty : clears that role's cookie (every cookie when no role is given). */
import wrap from '../utils/wrap.js';
import Faculty from '../models/Faculty.js';
import { session, cookieName, ROLES } from '../middleware/auth.js';
import audit from '../utils/audit.js';

const MODULE = { admin: 'ADMIN', faculty: 'FACULTY', team: 'TEAM', leaderboard: 'LEADERBOARD', attendance: 'ATTENDANCE', monitor: 'ADMIN' };

export const logout = wrap(async (req, res) => {
  const roles = ROLES.includes(req.query.role) ? [req.query.role] : ROLES;
  const user = roles.includes('faculty') && session(req, 'faculty');
  const faculty = user && await Faculty.findOneAndUpdate({ _id: user.id, activeSessionId: user.sid }, { activeSessionId: null }, { projection: { name: 1, department: 1 } }).lean();
  // record only a real sign-out of one panel
  const who = roles.length === 1 && MODULE[roles[0]] && session(req, roles[0]);
  if (who) {
    req.user = who;
    if (faculty) req.actor = { name: faculty.name, departmentId: faculty.department };
    audit(req, { module: MODULE[roles[0]], action: 'LOGOUT', targetType: 'Panel', targetLabel: `${roles[0].toUpperCase()} PANEL` });
  }
  roles.forEach((role) => res.clearCookie(cookieName(role)));
  res.json({ ok: true });
});
