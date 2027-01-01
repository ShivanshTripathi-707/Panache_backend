/** GET /faculty/me (profile, windows, terms) and POST /faculty/terms/accept. Both work before acceptance. */
import wrap from '../../utils/wrap.js';
import Faculty from '../../models/Faculty.js';
import { getSettings } from '../../utils/cache.js';
import audit from '../../utils/audit.js';

export const me = wrap(async (req, res) => {
  const s = await getSettings();
  const f = req.faculty;
  res.json({
    name: f.name,
    department: f.departmentName,
    termsText: s.termsText,
    termsVersion: s.termsVersion,
    mustAccept: f.termsAcceptedVersion < s.termsVersion,
  });
});

export const accept = wrap(async (req, res) => {
  const { termsVersion } = await getSettings();
  if (Number(req.body?.version) !== termsVersion) {
    return res.status(409).json({ message: 'The Terms & Conditions were updated. Please read them again.' });
  }
  await Faculty.updateOne({ _id: req.faculty.id }, { termsAcceptedVersion: termsVersion, termsAcceptedAt: new Date() });
  audit(req, { module: 'FACULTY', action: 'EDITED', targetType: 'Terms', targetLabel: `Accepted Terms & Conditions v${termsVersion}` });
  res.json({ ok: true });
});
