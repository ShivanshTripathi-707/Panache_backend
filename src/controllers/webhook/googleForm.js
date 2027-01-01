/**
 * POST /webhook/faculty : called by Google Apps Script for every Google Form submission.
 * Department matches an admin department -> faculty is added now. Otherwise -> Pending list for admin approval.
 * Phone numbers pasted with +91 / spaces are cleaned; anything that is not a 10-digit number is rejected.
 */
import wrap from '../../utils/wrap.js';
import env from '../../config/env.js';
import Faculty from '../../models/Faculty.js';
import PendingFaculty from '../../models/PendingFaculty.js';
import safeEqual from '../../utils/safeEqual.js';
import { getDepartments, getSettings } from '../../utils/cache.js';
import { sendMany } from '../../config/mailer.js';
import { welcomeFaculty } from '../../utils/emailTemplates.js';
import { cleanFaculty, checkFaculty, buildFaculty } from '../../services/facultyService.js';
import { upper, norm } from '../../utils/helpers.js';
import { normalizeFormPhone } from '../../utils/validators.js';
import audit from '../../utils/audit.js';

export const submit = wrap(async (req, res) => {
  const log = (targetLabel, departmentId) => audit(req, { module: 'ADMIN', action: 'CREATED', targetType: 'Faculty', targetLabel, departmentId }, { actorRole: 'system', actorName: 'GOOGLE FORM' });

  // 1. The secret header proves the request comes from our Apps Script
  if (!env.webhookSecret || !safeEqual(req.get('x-webhook-secret') || '', env.webhookSecret)) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  // 2. Clean + validate
  const row = cleanFaculty({ ...req.body, phone: normalizeFormPhone(req.body?.phone) });
  const departmentText = upper(req.body?.department);
  const problem = checkFaculty(row) || (!departmentText ? 'Department is missing.' : null);
  if (problem) return res.status(400).json({ message: problem });

  // 3. Already added?
  if (await Faculty.exists({ email: row.email })) return res.json({ status: 'duplicate' });

  // 4. Match the typed department with the admin's departments (case / spacing / "&" vs "and" ignored)
  const wanted = norm(departmentText);
  const department = (await getDepartments()).find((d) => norm(d.name) === wanted);

  if (!department) {
    const built = await buildFaculty(row, null, 'google_form');
    await PendingFaculty.updateOne(
      { email: row.email },
      { name: row.name, email: row.email, phone: row.phone, passwordHash: built.passwordHash, departmentName: departmentText },
      { upsert: true },
    );
    log(`${row.name} · ${row.email} (waiting for approval)`);
    return res.status(202).json({ status: 'pending' });
  }

  // 5. Add the faculty and send the welcome email
  try {
    await Faculty.create(await buildFaculty(row, department._id, 'google_form'));
  } catch (e) {
    if (e.code === 11000) return res.json({ status: 'duplicate' });
    throw e;
  }
  await PendingFaculty.deleteOne({ email: row.email });
  log(`${row.name} · ${row.email}`, department._id);
  const { termsText: terms } = await getSettings();
  sendMany([{ to: row.email, ...welcomeFaculty(row.name, { email: row.email, password: row.password, terms }) }]);
  res.status(201).json({ status: 'added' });
});
