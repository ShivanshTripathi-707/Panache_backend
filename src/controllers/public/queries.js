/** POST /public/queries : a question from the public Query page. */
import wrap from '../../utils/wrap.js';
import Query from '../../models/Query.js';
import { getDepartments } from '../../utils/cache.js';
import { str, upper } from '../../utils/helpers.js';
import { isEmail, MSG } from '../../utils/validators.js';

const SUCCESS = 'Your query has been submitted. The student council will reply on your email ID.';

export const create = wrap(async (req, res) => {
  const body = req.body || {};

  // Hidden "website" field: people never see it, bots fill it. Pretend success, store nothing.
  if (str(body.website)) return res.status(201).json({ ok: true, message: SUCCESS });

  const name = upper(body.name);
  const department = upper(body.department);
  const email = str(body.email).toLowerCase();
  const role = str(body.role);
  const message = upper(body.message);
  const bad = (text) => res.status(400).json({ message: text });

  if (name.length < 2) return bad('Please enter your name.');
  if (name.length > 100) return bad('Name is too long (maximum 100 characters).');
  if (!department || !(await getDepartments()).some((d) => upper(d.name) === department)) return bad('Please select your department.');
  if (!isEmail(email)) return bad(MSG.email);
  if (!['Faculty', 'Student'].includes(role)) return bad('Please choose whether you are a Faculty or a Student.');
  if (message.length < 10) return bad('Please write your query (at least 10 characters).');
  if (message.length > 2000) return bad('Your query is too long (maximum 2000 characters).');

  await Query.create({ name, department, email, role, message });
  res.status(201).json({ ok: true, message: SUCCESS });
});
