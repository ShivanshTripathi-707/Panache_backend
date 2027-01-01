/**
 * Faculty students (always limited to the faculty's OWN department).
 *  POST   /faculty/events/:eventId/students      register students (team events: plus team { teamId | teamName })
 *  GET    /faculty/students                      list the department's students
 *  PUT    /faculty/students/:id                  edit identity fields        (Editable Window only)
 *  DELETE /faculty/students/:id/events/:eventId  remove from an event        (Editable Window only)
 */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import Student from '../../models/Student.js';
import EventTeam from '../../models/EventTeam.js';
import RemovalLock from '../../models/RemovalLock.js';
import { getEvents, getSettings } from '../../utils/cache.js';
import { registerStudents, cleanStudentRow, MAX_BATCH } from '../../services/registrationService.js';
import { releaseSeats } from '../../services/seatService.js';
import { resolveTeam, pullFromTeams } from '../../services/teamService.js';
import { dropRegistration } from '../../services/removalService.js';
import { str, upper } from '../../utils/helpers.js';
import { isPhone, isDigits, ENROLLMENT_RE, MSG } from '../../utils/validators.js';
import audit, { diff, personLabel } from '../../utils/audit.js';

const send = (res, status, message) => res.status(status).json({ message });
const log = (action, s, changes) => ({ module: 'FACULTY', action, targetType: 'Student', targetId: s._id, targetLabel: personLabel(s), changes });
const CLOSED = 'The editable window is closed. Data cannot be changed right now.';

export const register = wrap(async (req, res) => {
  const { eventId } = req.params;
  if (!mongoose.isValidObjectId(eventId)) return send(res, 400, 'Invalid event.');

  const settings = await getSettings();
  // With registration closed, the Editable Window still lets removed students move to another event
  if (!settings.registrationOpen && !settings.editableWindowOpen) {
    return send(res, 403, 'Registration is currently closed by the admin. Students cannot be added right now.');
  }

  const rows = Array.isArray(req.body?.students) ? req.body.students : [];
  if (!rows.length) return send(res, 400, 'Add at least one student.');
  if (rows.length > MAX_BATCH) return send(res, 400, `You can submit at most ${MAX_BATCH} students at a time.`);

  const event = (await getEvents()).find((e) => String(e._id) === eventId);
  if (!event) return send(res, 404, 'This event no longer exists. Refresh the page.');

  let team = null;
  let created = false;
  if (event.isTeamEvent) {
    ({ team, created } = await resolveTeam({
      event, departmentId: req.faculty.departmentId, teamId: req.body.team?.teamId, teamName: req.body.team?.teamName,
    }));
  }

  let outcome;
  try {
    outcome = await registerStudents({ faculty: req.faculty, event, rows, team, onlyRemoved: !settings.registrationOpen });
  } finally {
    // a team created for this request must not stay behind empty
    if (created && !outcome?.saved) await EventTeam.deleteOne({ _id: team._id, members: { $size: 0 } });
  }

  // which students were added (results[i] belongs to rows[i])
  audit(req, outcome.results.flatMap((result, i) => (result.ok ? [log('CREATED', cleanStudentRow(rows[i]), {
    event: event.name, ...(team && { team: `${team.teamId} ${team.teamName}` }),
  })] : [])));
  if (created && outcome.saved) audit(req, { module: 'FACULTY', action: 'CREATED', targetType: 'EventTeam', targetId: team._id, targetLabel: `Team ${team.teamId} ${team.teamName} · ${event.name}` });

  res.status(outcome.saved ? 201 : 400).json({
    saved: outcome.saved,
    results: outcome.results,
    seats: outcome.seats,
    ...(team && outcome.saved && { team: { teamId: team.teamId, teamName: team.teamName } }),
    ...(!outcome.saved && { message: 'No students were saved. See the reasons below.' }),
  });
});

export const list = wrap(async (req, res) => {
  const students = await Student.find(
    { departmentId: req.faculty.departmentId },
    'name enrollment erp email phone registrations.eventId registrations.eventName registrations.category',
  ).sort('name').limit(2000).lean();
  res.json(students);
});

export const update = wrap(async (req, res) => {
  if (!(await getSettings()).editableWindowOpen) return send(res, 403, CLOSED);
  if (!mongoose.isValidObjectId(req.params.id)) return send(res, 400, 'Invalid request.');

  const data = {
    name: upper(req.body?.name), erp: str(req.body?.erp),
    enrollment: upper(req.body?.enrollment), phone: str(req.body?.phoneNumber ?? req.body?.phone),
  };
  if (data.name.length < 2 || data.name.length > 100) return send(res, 400, 'Enter the student name (2 to 100 characters).');
  if (!isDigits(data.erp, 20)) return send(res, 400, MSG.erp);
  if (!ENROLLMENT_RE.test(data.enrollment)) return send(res, 400, MSG.enrollment);
  if (!isPhone(data.phone)) return send(res, 400, MSG.phone);

  const before = await Student.findOneAndUpdate(
    { _id: req.params.id, departmentId: req.faculty.departmentId }, data, { projection: { name: 1, erp: 1, enrollment: 1, phone: 1 } },
  ).lean();
  if (!before) return send(res, 404, 'Student not found in your department.');

  // a removal lock follows the student when the ERP is corrected
  if (before.erp !== data.erp) await RemovalLock.updateOne({ erp: before.erp }, { erp: data.erp, enrollment: data.enrollment });
  audit(req, log('EDITED', { _id: req.params.id, ...data }, diff(before, data)));
  res.json({ ok: true });
});

export const removeFromEvent = wrap(async (req, res) => {
  const { id, eventId } = req.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(eventId)) return send(res, 400, 'Invalid request.');
  if (!(await getSettings()).editableWindowOpen) return send(res, 403, CLOSED);

  const faculty = req.faculty;
  const [student, team] = await Promise.all([
    Student.findOne({ _id: id, departmentId: faculty.departmentId }).lean(),
    EventTeam.findOne({ eventId, 'members.studentId': id }, 'teamId members').lean(),
  ]);
  if (!student) return send(res, 404, 'Student not found in your department.');

  const member = team?.members.find((m) => String(m.studentId) === id);
  if (member?.addedByFacultyId && String(member.addedByFacultyId) !== String(faculty.id)) {
    return send(res, 403, 'This team member was added by another faculty. Only they can remove this student.');
  }

  const { registration, studentRemoved } = await dropRegistration({
    student, eventId, meta: { deletedByRole: 'faculty', deletedBy: faculty.id, teamId: team?.teamId },
  });
  await Promise.all([
    releaseSeats(registration.eventId, faculty.departmentId, 1),
    team && pullFromTeams(student._id, eventId),
    RemovalLock.updateOne(
      { erp: student.erp },
      { $set: { enrollment: student.enrollment }, $addToSet: { removedFromEventIds: registration.eventId } },
      { upsert: true },
    ),
  ]);

  audit(req, log('DELETED', student, { event: registration.eventName, studentRemoved, ...(team && { team: team.teamId }) }));
  res.json({ ok: true, studentRemoved });
});
