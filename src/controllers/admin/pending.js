/** Admin: Google Form faculty waiting for a department (approve / reject). */
import wrap from '../../utils/wrap.js';
import Faculty from '../../models/Faculty.js';
import PendingFaculty from '../../models/PendingFaculty.js';
import Department from '../../models/Department.js';
import { getSettings } from '../../utils/cache.js';
import { sendMany } from '../../config/mailer.js';
import { welcomeFaculty } from '../../utils/emailTemplates.js';
import audit from '../../utils/audit.js';

export const approve = wrap(async (req, res) => {
  const [pending, department] = await Promise.all([
    PendingFaculty.findById(req.params.id).lean(),
    Department.findById(req.body?.departmentId, '_id').lean(),
  ]);
  if (!pending || !department) return res.status(404).json({ message: 'Pending entry or department not found.' });

  let created = true;
  try {
    await Faculty.create({
      name: pending.name, email: pending.email, phone: pending.phone, passwordHash: pending.passwordHash,
      department: department._id, isActive: true, canAccessLeaderboard: false, source: 'google_form',
    });
  } catch (e) {
    if (e.code !== 11000) throw e;
    created = false;   // already added meanwhile: just clean up
  }

  await PendingFaculty.deleteOne({ _id: pending._id });
  audit(req, { module: 'ADMIN', action: 'APPROVED', targetType: 'PendingFaculty', departmentId: department._id, targetLabel: `${pending.name} · ${pending.email}` });
  if (created) {
    const { termsText: terms } = await getSettings();
    sendMany([{ to: pending.email, ...welcomeFaculty(pending.name, { email: pending.email, terms }) }]);
  }
  res.json({ ok: true });
});

export const reject = wrap(async (req, res) => {
  const pending = await PendingFaculty.findByIdAndDelete(req.params.id, { projection: { name: 1, email: 1 } }).lean();
  if (pending) audit(req, { module: 'ADMIN', action: 'REJECTED', targetType: 'PendingFaculty', targetLabel: `${pending.name} · ${pending.email}` });
  res.json({ ok: true });
});
