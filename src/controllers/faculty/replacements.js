import wrap from '../../utils/wrap.js';
import ReplacementRequest from '../../models/ReplacementRequest.js';
import { getSettings } from '../../utils/cache.js';
import { createRequest } from '../../services/replacementService.js';
import audit, { personLabel } from '../../utils/audit.js';

export const list = wrap(async (req, res) => {
  res.json(await ReplacementRequest.find(
    { facultyId: req.faculty.id }, 'eventName oldStudent newStudentData.name newStudentData.erp status rejectionReason createdAt',
  ).sort('-createdAt').limit(100).lean());
});

export const create = wrap(async (req, res) => {
  const s = await getSettings();
  if (!s.replacementWindowOpen || s.editableWindowOpen) return res.status(403).json({ message: 'The replacement window is not open.' });
  const made = await createRequest({ faculty: req.faculty, body: req.body || {} });
  audit(req, {
    module: 'REPLACEMENT', action: 'CREATED', targetType: 'ReplacementRequest',
    targetLabel: `${made.eventName}: ${personLabel(made.old)} → ${personLabel(made.data)}`,
  });
  res.status(201).json({ ok: true });
});
