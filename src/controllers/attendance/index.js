/** Event attendance panel. Fixed ID / password from .env (case-sensitive), or a faculty with permission. */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import env from '../../config/env.js';
import panelLogin from '../../services/panelLogin.js';
import audit, { personLabel, actorOf } from '../../utils/audit.js';
import Student from '../../models/Student.js';
import Attendance from '../../models/Attendance.js';
import EventTeam from '../../models/EventTeam.js';
import { getEvents } from '../../utils/cache.js';

const invalid = (res) => res.status(400).json({ message: 'Invalid request.' });

export const login = panelLogin({ role: 'attendance', permission: 'canAccessAttendancePanel', module: 'ATTENDANCE', fixed: () => env.attendance });

/** What this login may do (the replacement tab is shown only with the permission). */
export const me = (req, res) => res.json({ name: req.actor?.name || req.user.by, canHandleReplacements: Boolean(req.permissions.canHandleReplacements) });

export const events = wrap(async (req, res) => res.json(await getEvents()));

/** 3 indexed queries in parallel; searching happens in the browser. */
export const students = wrap(async (req, res) => {
  const { eventId } = req.params;
  if (!mongoose.isValidObjectId(eventId)) return invalid(res);
  const [rows, marks, teams] = await Promise.all([
    Student.find({ 'registrations.eventId': eventId }, 'name erp enrollment department').sort('name').limit(5000).lean(),
    Attendance.find({ eventId }, 'studentId status').lean(),
    EventTeam.find({ eventId }, 'teamId teamName members.studentId').lean(),
  ]);
  const status = new Map(marks.map((m) => [String(m.studentId), m.status]));
  const team = new Map(teams.flatMap((t) => t.members.map((m) => [String(m.studentId), { teamId: t.teamId, teamName: t.teamName }])));
  res.json(rows.map((s) => ({ ...s, status: status.get(String(s._id)) || null, ...team.get(String(s._id)) })));
});

export const mark = wrap(async (req, res) => {
  const { eventId, studentId } = req.params;
  const { status } = req.body || {};
  if (![eventId, studentId].every((v) => mongoose.isValidObjectId(v)) || !['PRESENT', 'ABSENT'].includes(status)) return invalid(res);

  // this update is also the check that the student is registered for the event (it returns the old value for the log)
  const before = await Student.findOneAndUpdate(
    { _id: studentId, 'registrations.eventId': eventId },
    { $set: { 'registrations.$.attendance': status === 'PRESENT' ? 'Present' : 'Absent' } },
    { projection: { name: 1, erp: 1, enrollment: 1, departmentId: 1, registrations: 1 } },
  ).lean();
  if (!before) return res.status(404).json({ message: 'This student is not registered for this event.' });

  await Attendance.updateOne({ eventId, studentId }, { status, markedBy: actorOf(req).actorName, markedAt: new Date() }, { upsert: true });

  const registration = before.registrations.find((r) => String(r.eventId) === eventId);
  audit(req, {
    module: 'ATTENDANCE', action: 'ATTENDANCE_MARKED', targetType: 'Student', targetId: studentId, departmentId: before.departmentId,
    targetLabel: `${personLabel(before)} · ${registration?.eventName || ''}`,
    changes: { attendance: { from: registration?.attendance, to: status === 'PRESENT' ? 'Present' : 'Absent' } },
  });
  res.json({ ok: true });
});
