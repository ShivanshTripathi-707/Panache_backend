/**
 * Faculty guard: one indexed query checks the single-device session and loads the faculty context
 * (the department comes from the cache). Controllers use req.faculty.
 */
import Faculty from '../models/Faculty.js';
import { getDepartments, getSettings } from '../utils/cache.js';
import { session, EXPIRED } from './auth.js';
import wrap from '../utils/wrap.js';

export const facultySession = wrap(async (req, res, next) => {
  const user = session(req, 'faculty');
  const faculty = user && await Faculty.findById(user.id, 'name department isActive activeSessionId sessionExpiresAt termsAcceptedVersion').lean();
  if (!faculty || faculty.isActive === false || faculty.activeSessionId !== user.sid || !(faculty.sessionExpiresAt > new Date())) {
    return res.status(401).json(EXPIRED);
  }

  const department = (await getDepartments()).find((d) => String(d._id) === String(faculty.department));
  if (!department || department.facultyLoginAllowed === false) {
    return res.status(403).json({ message: 'Your department is not set up or login is not allowed. Please contact the student council.' });
  }

  req.user = user;
  req.faculty = {
    id: faculty._id,
    name: faculty.name,
    departmentId: department._id,
    departmentName: department.name,
    maxCategories: department.maxCategories ?? 2,
    allowSameCategory: Boolean(department.allowSameCategory),
    termsAcceptedVersion: faculty.termsAcceptedVersion || 0,
  };
  next();
});

/** No data is reachable until the current Terms & Conditions are accepted. */
export const requireTerms = wrap(async (req, res, next) => {
  const { termsVersion } = await getSettings();
  if (req.faculty.termsAcceptedVersion < termsVersion) {
    return res.status(403).json({ code: 'TERMS', message: 'Please accept the Terms & Conditions first.' });
  }
  next();
});
