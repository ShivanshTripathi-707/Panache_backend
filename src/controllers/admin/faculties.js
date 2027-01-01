/** Admin: faculty (add many at once, edit, delete, leaderboard access, resend welcome email). */
import wrap from '../../utils/wrap.js';
import Faculty from '../../models/Faculty.js';
import DeletedFaculty from '../../models/DeletedFaculty.js';
import archive from '../../utils/archive.js';
import { getDepartments, getSettings } from '../../utils/cache.js';
import { sendMany, sendMail, explainMailError } from '../../config/mailer.js';
import { welcomeFaculty } from '../../utils/emailTemplates.js';
import { cleanFaculty, checkFaculty, buildFaculty } from '../../services/facultyService.js';
import { pick, upper } from '../../utils/helpers.js';
import { isPhone, MSG } from '../../utils/validators.js';
import mongoose from 'mongoose';
import audit, { diff } from '../../utils/audit.js';

const entry = (action, f, changes) => ({
  module: 'ADMIN', action, targetType: 'Faculty', targetId: f._id, departmentId: mongoose.isValidObjectId(f.department) ? f.department : undefined,
  targetLabel: `${f.name} · ${f.email}`, changes,
});

/**
 * POST /admin/faculties/bulk  { faculties: [{ name, email, phone, departmentId, password }] }
 * Many faculty -> 1 query for existing emails + ONE insertMany. A welcome email goes to each saved faculty.
 */
export const bulkCreate = wrap(async (req, res) => {
  const departments = new Map((await getDepartments()).map((d) => [String(d._id), d]));   // cached
  const rows = (Array.isArray(req.body?.faculties) ? req.body.faculties : [])
    .slice(0, 200)
    .map((f) => ({ ...cleanFaculty(f || {}), department: String(f?.departmentId || '') }));

  const existing = new Set(
    (await Faculty.find({ email: { $in: rows.map((r) => r.email) } }, 'email').lean()).map((f) => f.email),
  );

  const failed = [];
  const valid = [];
  const seen = new Set();

  for (const row of rows) {
    const problem =
      checkFaculty(row) ||
      (!departments.has(row.department) ? 'Department not found.' : null) ||
      (existing.has(row.email) || seen.has(row.email) ? 'This email already exists.' : null);

    if (problem) { failed.push({ email: row.email, reason: problem }); continue; }
    seen.add(row.email);
    valid.push(row);
  }

  const docs = await Promise.all(valid.map((row) => buildFaculty(row, row.department, 'admin')));

  let saved = 0;
  let stored = [];
  if (docs.length) {
    try {
      stored = (await Faculty.insertMany(docs, { ordered: false })).map((d) => d.email);
      saved = stored.length;
    } catch (e) {
      stored = (e.insertedDocs || []).map((d) => d.email);
      saved = stored.length;
      failed.push({ reason: e.code === 11000 ? 'A duplicate was found while saving.' : e.message });
    }
  }

  if (saved) {
    const { termsText: terms } = await getSettings();
    sendMany(valid.filter((r) => stored.includes(r.email)).map((r) => ({ to: r.email, ...welcomeFaculty(r.name, { email: r.email, password: r.password, terms }) })));   // not awaited
  }

  audit(req, valid.filter((r) => stored.includes(r.email)).map((r) => entry('CREATED', { name: r.name, email: r.email, department: r.department })));

  res.status(saved ? 201 : 400).json({
    saved,
    failed,
    ...(!saved && { message: 'No faculties were saved. See the reasons below.' }),
  });
});

export const update = wrap(async (req, res) => {
  const data = pick(req.body, ['name', 'phone', 'department', 'isActive']);
  if (data.name !== undefined) data.name = upper(data.name);
  if (data.phone !== undefined && !isPhone(data.phone)) return res.status(400).json({ message: MSG.phone });

  const before = await Faculty.findOneAndUpdate({ _id: req.params.id }, data, { runValidators: true, projection: { name: 1, email: 1, phone: 1, department: 1, isActive: 1 } }).lean();
  if (!before) return res.status(404).json({ message: 'Faculty not found.' });
  audit(req, entry('EDITED', before, diff(before, data)));
  res.json({ ok: true });
});

export const remove = wrap(async (req, res) => {
  const faculty = await Faculty.findById(req.params.id, 'name email department').lean();
  const ok = faculty && await archive(Faculty, DeletedFaculty, req.params.id, { deletedBy: 'admin' });
  if (ok) audit(req, entry('DELETED', faculty));
  ok ? res.json({ ok: true }) : res.status(404).json({ message: 'Faculty not found.' });
});

/** PUT /admin/faculties/leaderboard-access  { facultyIds } : exactly these faculty get access (one bulk write). */
export const leaderboardAccess = wrap(async (req, res) => {
  const ids = (Array.isArray(req.body?.facultyIds) ? req.body.facultyIds : []).filter((id) => mongoose.isValidObjectId(id));
  await Faculty.bulkWrite([
    { updateMany: { filter: {}, update: { canAccessLeaderboard: false } } },
    { updateMany: { filter: { _id: { $in: ids } }, update: { canAccessLeaderboard: true } } },
  ]);
  audit(req, { module: 'ADMIN', action: 'EDITED', targetType: 'Faculty', targetLabel: `Leaderboard access: ${ids.length} faculty`, changes: { facultyIds: ids } });
  res.json({ ok: true, count: ids.length });
});

/** POST /admin/faculties/:id/resend-welcome */
export const resendWelcome = wrap(async (req, res) => {
  const faculty = await Faculty.findById(req.params.id, 'name email').lean();
  if (!faculty) return res.status(404).json({ message: 'Faculty not found.' });

  try {
    const { termsText: terms } = await getSettings();
    await sendMail({ to: faculty.email, ...welcomeFaculty(faculty.name, { email: faculty.email, terms }) });
    audit(req, entry('EMAIL_SENT', faculty));
    res.json({ ok: true, message: `Welcome email sent to ${faculty.email}.` });
  } catch (e) {
    res.status(502).json({ message: `Email failed: ${explainMailError(e)}` });
  }
});

/** POST /admin/faculties/:id/clear-session : frees a stuck single-device login. */
export const clearSession = wrap(async (req, res) => {
  const faculty = await Faculty.findOneAndUpdate({ _id: req.params.id }, { activeSessionId: null }, { projection: { name: 1, email: 1, department: 1 } }).lean();
  if (!faculty) return res.status(404).json({ message: 'Faculty not found.' });
  audit(req, entry('EDITED', faculty, { session: 'cleared' }));
  res.json({ ok: true });
});

const PERMISSIONS = ['canAccessAttendancePanel', 'canAccessTeamPanel', 'canHandleReplacements'];

/** PUT /admin/faculties/:id/permissions { canAccessAttendancePanel, canAccessTeamPanel, canHandleReplacements } */
export const permissions = wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid request.' });
  const set = Object.fromEntries(PERMISSIONS.filter((k) => typeof req.body?.[k] === 'boolean').map((k) => [k, req.body[k]]));
  if (!Object.keys(set).length) return res.status(400).json({ message: 'Choose a permission to change.' });
  // replacements live inside the attendance panel, so removing the panel removes them too
  if (set.canAccessAttendancePanel === false) set.canHandleReplacements = false;

  const before = await Faculty.findOneAndUpdate(
    { _id: req.params.id },
    { $set: Object.fromEntries(Object.entries(set).map(([k, v]) => [`permissions.${k}`, v])) },
    { projection: { name: 1, email: 1, department: 1, permissions: 1 } },
  ).lean();
  if (!before) return res.status(404).json({ message: 'Faculty not found.' });
  audit(req, entry('EDITED', before, diff(before.permissions || {}, set)));
  res.json({ ok: true });
});
