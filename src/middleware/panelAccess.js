/**
 * Attendance and Team panels accept the fixed panel ID, or a faculty the admin gave permission to.
 * For faculty the permission is read from the database on EVERY request, so revoking it works at once.
 */
import Faculty from '../models/Faculty.js';
import { session, EXPIRED } from './auth.js';
import wrap from '../utils/wrap.js';

const DENIED = 'You do not have permission for this. Please contact the admin.';

export const panelAccess = (role, permission) => wrap(async (req, res, next) => {
  req.user = session(req, role);
  if (!req.user) return res.status(401).json(EXPIRED);
  if (!req.user.fid) {
    req.permissions = {};   // the shared fixed ID never carries special permissions
    return next();
  }
  const faculty = await Faculty.findById(req.user.fid, 'name department isActive permissions').lean();
  if (!faculty || faculty.isActive === false || !faculty.permissions?.[permission]) return res.status(403).json({ message: DENIED });
  req.permissions = faculty.permissions;
  req.actor = { name: faculty.name, departmentId: faculty.department };
  next();
});

/** Replacements need their own permission on top of the attendance panel. */
export const canHandleReplacements = (req, res, next) =>
  req.permissions?.canHandleReplacements ? next() : res.status(403).json({ message: DENIED });
