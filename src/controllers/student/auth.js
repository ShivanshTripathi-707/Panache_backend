/** POST /student/login : college email + ERP number. */
import wrap from '../../utils/wrap.js';
import Student from '../../models/Student.js';
import { sign } from '../../middleware/auth.js';
import { fail, reset } from '../../middleware/rateLimiter.js';

export const login = wrap(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const erp = String(req.body.erp || '').trim();

  if (!email || !erp) return res.status(400).json({ message: 'Please enter your college email ID and ERP number.' });

  const student = await Student.findOne({ email }, 'erp').lean();
  if (!student) return fail(req, res, 'Account not found. Please check your college email, or ask your faculty to register you.');
  if (student.erp !== erp) return fail(req, res, 'Either email or ERP number is wrong. Please check and try again.');

  await reset(req);
  sign(res, { role: 'student', id: student._id });
  res.json({ ok: true });
});
