/**
 * Admin: students.
 *  PUT    /admin/students/:id        edit name / email / ERP / phone
 *  DELETE /admin/students/:id        archive the whole student and free all of their seats
 *  PATCH  /admin/students/:id/shift  replace one registration with another (seats are respected, a REASON is mandatory)
 *  GET    /admin/shifts              the latest shifts with their reasons
 */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import Student from '../../models/Student.js';
import DeletedStudent from '../../models/DeletedStudent.js';
import Event from '../../models/Event.js';
import ShiftLog from '../../models/ShiftLog.js';
import EventTeam from '../../models/EventTeam.js';
import { pullFromTeams } from '../../services/teamService.js';
import archive from '../../utils/archive.js';
import { claimSeats, releaseSeats, releaseMany } from '../../services/seatService.js';
import { participationProblem, getSpecialIds } from '../../services/participationService.js';
import { getDepartments } from '../../utils/cache.js';
import { pick, str, upper } from '../../utils/helpers.js';
import { isEmail, isPhone, isDigits, MSG } from '../../utils/validators.js';
import audit, { diff, personLabel } from '../../utils/audit.js';

const send = (res, status, message) => res.status(status).json({ message });
const log = (action, s, changes) => ({ module: 'ADMIN', action, targetType: 'Student', targetId: s._id, departmentId: s.departmentId, targetLabel: personLabel(s), changes });

export const update = wrap(async (req, res) => {
  const data = pick(req.body || {}, ['name', 'email', 'erp', 'phone']);
  for (const key of Object.keys(data)) data[key] = key === 'name' ? upper(data[key]) : str(data[key]);
  if (data.email) data.email = data.email.toLowerCase();

  if (data.name !== undefined && (data.name.length < 2 || data.name.length > 100)) return send(res, 400, 'Enter the student name (2 to 100 characters).');
  if (data.email !== undefined && !isEmail(data.email)) return send(res, 400, MSG.email);
  if (data.erp !== undefined && !isDigits(data.erp, 20)) return send(res, 400, MSG.erp);
  if (data.phone !== undefined && !isPhone(data.phone)) return send(res, 400, MSG.phone);

  const before = await Student.findOneAndUpdate({ _id: req.params.id }, data, { runValidators: true, projection: { name: 1, email: 1, erp: 1, phone: 1, enrollment: 1, departmentId: 1 } }).lean();
  if (!before) return send(res, 404, 'Student not found.');
  audit(req, log('EDITED', { ...before, ...data }, diff(before, data)));
  res.json({ ok: true });
});

export const remove = wrap(async (req, res) => {
  const student = await Student.findById(req.params.id, 'name erp enrollment departmentId registrations').lean();
  if (!student) return send(res, 404, 'Student not found.');

  const teams = await EventTeam.find({ 'members.studentId': student._id }, 'teamId -_id').lean();
  const ok = await archive(Student, DeletedStudent, req.params.id, { deletedByRole: 'admin', teams });
  if (!ok) return send(res, 404, 'Student not found.');

  await pullFromTeams(student._id);
  // every event the student held gives its seat back (ONE bulk write)
  await releaseMany(student.registrations.map((r) => ({ eventId: r.eventId, departmentId: student.departmentId })));
  audit(req, log('DELETED', student, { events: student.registrations.map((r) => r.eventName), teams: teams.map((t) => t.teamId) }));
  res.json({ ok: true });
});

/**
 * Shift REPLACES one registration with another; it never adds a second one.
 * Blocked (with a clear message) when the student already has that event or another event in that category,
 * or when the student's department has no free seat in the new event.
 */
export const shift = wrap(async (req, res) => {
  // The reason is mandatory and is stored with the shift
  const reason = upper(req.body.reason);
  if (reason.length < 3) return send(res, 400, 'Please enter the reason for shifting this student (at least 3 characters).');
  if (reason.length > 300) return send(res, 400, 'The reason is too long (maximum 300 characters).');

  const toEventId = req.body.toEventId;
  const [student, event] = await Promise.all([
    Student.findById(req.params.id, 'name erp enrollment departmentId department registrations updatedAt').lean(),
    mongoose.isValidObjectId(toEventId) ? Event.findById(toEventId, 'name category').lean() : null,
  ]);
  if (!student) return send(res, 404, 'Student not found.');
  if (!event) return send(res, 404, 'The event you are moving to was not found.');

  const from = String(req.body.fromEventId);
  const to = String(event._id);
  const index = student.registrations.findIndex((r) => String(r.eventId) === from);

  if (index < 0) return send(res, 404, 'The student is no longer registered for the event you are moving from. Refresh the page and try again.');
  if (from === to) return send(res, 400, 'The student is already registered for this event.');

  // the same rules as when a faculty registers a student (special events / special departments included)
  const others = student.registrations.filter((_, i) => i !== index);
  const department = (await getDepartments()).find((d) => String(d._id) === String(student.departmentId)) || { maxCategories: 2, allowSameCategory: false };
  const problem = participationProblem({ registrations: others, event, department, specialIds: await getSpecialIds() });
  if (problem) return send(res, 409, `${student.name}: ${problem}`);

  // take a seat in the new event first
  if (!(await claimSeats(event._id, student.departmentId, 1))) {
    return send(res, 409, `No free seat for ${student.department} in ${event.name}. Add seats in the Seats tab first.`);
  }

  const registrations = student.registrations.map((r, i) =>
    i === index ? { category: event.category, eventId: event._id, eventName: event.name, attendance: 'Unmarked', addedBy: r.addedBy } : r,
  );

  // only write when nobody changed this student since we read it
  const guard = { _id: student._id, ...(student.updatedAt ? { updatedAt: student.updatedAt } : {}) };
  const result = await Student.updateOne(guard, { $set: { registrations } });
  if (!result.matchedCount) {
    await releaseSeats(event._id, student.departmentId, 1);   // undo the claim
    return send(res, 409, 'This student was just changed by someone else. Refresh the page and try again.');
  }

  await releaseSeats(student.registrations[index].eventId, student.departmentId, 1);   // old event's seat is free again

  await pullFromTeams(student._id, from);   // leaves the old event's team

  // keep the record (a failure here must not undo the shift)
  ShiftLog.create({
    studentId: student._id, studentName: student.name, erp: student.erp, department: student.department,
    fromEventId: student.registrations[index].eventId, fromEventName: student.registrations[index].eventName,
    toEventId: event._id, toEventName: event.name, reason,
  }).catch((e) => console.error('shift log failed:', e.message));
  audit(req, log('EDITED', student, { event: { from: student.registrations[index].eventName, to: event.name }, reason }));

  res.json({ ok: true });
});

/** GET /admin/shifts : the latest 100 shifts, newest first. */
export const shiftHistory = wrap(async (req, res) => {
  res.json(await ShiftLog.find().sort('-createdAt').limit(100).lean());
});
