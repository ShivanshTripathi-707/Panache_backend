/**
 * services/registrationService.js
 * Registers students for ONE event on behalf of a faculty (one student or many).
 *
 * Rules enforced here:
 *  - ERP is unique. A student who already exists (same ERP) is ADDED to this event
 *    (a student can play in up to `maxCategories` categories, one event per category).
 *  - Only students of the faculty's own department.
 *  - Seats: a department can register at most the seats the admin allotted for this event.
 *    Faculty may come back later and fill the remaining seats.
 *
 * Database work for a whole batch: 2 reads (students, seat row) + 1 atomic seat claim
 * + 1 insertMany (+1 update per already-existing student). Team events add 1 read + 1 atomic push.
 */
import mongoose from 'mongoose';
import Student from '../models/Student.js';
import RemovalLock from '../models/RemovalLock.js';
import EventTeam from '../models/EventTeam.js';
import { addMembers } from './teamService.js';
import { claimSeats, releaseSeats, getSeatRow } from './seatService.js';
import { participationProblem, getSpecialIds } from './participationService.js';
import { str, upper } from '../utils/helpers.js';
import { isEmail, isPhone, isDigits, ENROLLMENT_RE, MSG } from '../utils/validators.js';

export const MAX_BATCH = 50;

/** Trims / normalises one submitted row. */
export const cleanStudentRow = (input) => {
  const row = input || {};   // a null row in the request must not crash the server
  return {
    name: upper(row.name),
    enrollment: upper(row.enrollment),
    email: str(row.email).toLowerCase(),
    erp: str(row.erp),
    phone: str(row.phone),
  };
};

/** Returns a message when the row breaks a rule, or null when it is fine. */
export const checkStudentRow = (s) => {
  if (s.name.length < 2 || s.name.length > 100) return 'Enter the student name (2 to 100 characters).';
  if (!ENROLLMENT_RE.test(s.enrollment)) return MSG.enrollment;
  if (!isEmail(s.email)) return MSG.email;
  if (!isDigits(s.erp, 20)) return MSG.erp;
  if (!isPhone(s.phone)) return MSG.phone;
  return null;
};

/**
 * @param {object} args
 * @param {object} args.faculty  { id, name, departmentId, departmentName, maxCategories }
 * @param {object} args.event    lean Event document
 * @param {Array}  args.rows     submitted students
 * @returns {{ saved:number, results:Array, seats:object }}  results[i] belongs to rows[i]
 */
export const registerStudents = async ({ faculty, event, rows, team = null, onlyRemoved = false }) => {
  const items = rows.slice(0, MAX_BATCH).map(cleanStudentRow);
  const results = items.map((s) => ({ erp: s.erp, name: s.name, ok: false, reason: null }));
  const reject = (i, reason) => { results[i].reason = reason; };

  // ---- 1. Field rules + duplicates inside the submitted list ----
  const seen = new Set();
  items.forEach((s, i) => {
    const problem = checkStudentRow(s);
    if (problem) return reject(i, problem);
    if (seen.has(s.erp)) return reject(i, 'This ERP number is listed twice in your list.');
    seen.add(s.erp);
  });

  const valid = items.map((_, i) => i).filter((i) => !results[i].reason);
  if (!valid.length) return { saved: 0, results, seats: null };

  // ---- 2. One query finds every student that already uses one of these ERP / enrollment / email ----
  const found = await Student.find(
    {
      $or: [
        { erp: { $in: valid.map((i) => items[i].erp) } },
        { enrollment: { $in: valid.map((i) => items[i].enrollment) } },
        { email: { $in: valid.map((i) => items[i].email) } },
      ],
    },
    'name enrollment erp email departmentId registrations updatedAt',
  ).lean();

  const byErp = new Map(found.map((s) => [s.erp, s]));
  const byEnrollment = new Map(found.map((s) => [s.enrollment, s]));
  const byEmail = new Map(found.map((s) => [s.email, s]));

  const specialIds = await getSpecialIds();   // from the cache

  // Students removed from an event may never be added back to it
  const locks = await RemovalLock.find({
    $or: [{ erp: { $in: valid.map((i) => items[i].erp) } }, { enrollment: { $in: valid.map((i) => items[i].enrollment) } }],
  }).lean();
  const lockFor = (s) => locks.filter((l) => l.erp === s.erp || l.enrollment === s.enrollment);

  // Team events: nobody may be in two teams of the same event
  const inTeam = new Set();
  if (team && found.length) {
    const ids = found.map((s) => s._id);
    const taken = await EventTeam.find({ eventId: event._id, 'members.studentId': { $in: ids } }, 'members.studentId').lean();
    taken.forEach((t) => t.members.forEach((m) => inTeam.add(String(m.studentId))));
  }

  // ---- 3. Decide for each row: new student, or an existing student joining one more event ----
  const plans = [];                       // { i, s, existing }
  const batchEnrollments = new Set();
  const batchEmails = new Set();

  for (const i of valid) {
    const s = items[i];
    const existing = byErp.get(s.erp);
    const own = lockFor(s);

    if (own.some((l) => l.removedFromEventIds.some((id) => String(id) === String(event._id)))) {
      reject(i, `This student was removed from ${event.name} and cannot be added back to it.`);
      continue;
    }
    if (onlyRemoved && !own.length) {
      reject(i, 'Registration is closed: only students removed from another event can be added now.');
      continue;
    }

    if (existing) {
      if (String(existing.departmentId) !== String(faculty.departmentId)) {
        reject(i, 'This ERP number belongs to a student of another department.');
        continue;
      }
      if (existing.enrollment !== s.enrollment || existing.email !== s.email) {
        reject(i, 'This ERP number is already registered with a different enrollment number or email.');
        continue;
      }
      if (team && inTeam.has(String(existing._id))) {
        reject(i, 'This student is already in a team for this event.');
        continue;
      }
      // registered for this team event but without a team yet: joins the team, no new seat
      if (team && existing.registrations.some((r) => String(r.eventId) === String(event._id))) {
        plans.push({ i, s, existing, joinOnly: true });
        continue;
      }
      // category / event limits (special events and special departments are handled inside)
      const problem = participationProblem({ registrations: existing.registrations || [], event, department: faculty, specialIds });
      if (problem) {
        reject(i, problem);
        continue;
      }
      plans.push({ i, s, existing });
      continue;
    }

    // New student: enrollment / email must not belong to somebody else
    if (byEnrollment.has(s.enrollment) || batchEnrollments.has(s.enrollment)) {
      reject(i, 'This enrollment number is already used by another student.');
      continue;
    }
    if (byEmail.has(s.email) || batchEmails.has(s.email)) {
      reject(i, 'This email is already used by another student.');
      continue;
    }
    batchEnrollments.add(s.enrollment);
    batchEmails.add(s.email);
    plans.push({ i, s, existing: null });
  }
  if (!plans.length) return { saved: 0, results, seats: null };

  // ---- 4. Room in the team, then seats: only as many students as there are free places ----
  let candidates = plans;
  if (team) {
    const room = Math.max(0, team.maxSize - team.members.length);
    candidates.slice(room).forEach((p) => reject(p.i, `Team ${team.teamName} is full (${team.maxSize} members).`));
    candidates = candidates.slice(0, room);
    if (!candidates.length) return { saved: 0, results, seats: null };
  }

  const seat = await getSeatRow(event._id, faculty.departmentId);
  const free = seat?.free ?? 0;
  const needSeat = candidates.filter((p) => !p.joinOnly);

  if (needSeat.length && (!seat || seat.seats === 0)) {
    needSeat.forEach((p) => reject(p.i, `No seats are allotted to your department for ${event.name}. Please contact the admin.`));
  }
  const seated = needSeat.slice(0, free);
  if (seat?.seats) needSeat.slice(free).forEach((p) => reject(p.i, `All ${seat.seats} seats of your department for ${event.name} are already taken.`));

  // Atomic claim; fails when someone else took the seats in the meantime
  if (seated.length && !(await claimSeats(event._id, faculty.departmentId, seated.length))) {
    seated.forEach((p) => reject(p.i, 'Seats were just taken by someone else. Refresh and try again.'));
    return { saved: 0, results, seats: null };
  }
  const accepted = [...seated, ...candidates.filter((p) => p.joinOnly)];
  if (!accepted.length) return { saved: 0, results, seats: { seats: seat?.seats ?? 0, free } };

  // ---- 5. Write ----
  const registration = {
    category: event.category,
    eventId: event._id,
    eventName: event.name,
    attendance: 'Unmarked',
    addedBy: faculty.id,
  };

  const done = [];
  const markSaved = (p) => { results[p.i].ok = true; done.push(p); };
  accepted.filter((p) => p.joinOnly).forEach(markSaved);

  const newPlans = seated.filter((p) => !p.existing);
  const oldPlans = seated.filter((p) => p.existing);
  newPlans.forEach((p) => { p.id = new mongoose.Types.ObjectId(); });

  // 5a. new students: ONE insertMany
  if (newPlans.length) {
    const docs = newPlans.map(({ s, id }) => ({
      _id: id,
      ...s,
      department: faculty.departmentName,
      departmentId: faculty.departmentId,
      addedByFaculty: faculty.id,
      addedByFacultyName: faculty.name,
      registrations: [registration],
    }));

    let stored = null;
    try {
      const inserted = await Student.insertMany(docs, { ordered: false });
      if (inserted.length === docs.length) stored = new Set(newPlans.map((p) => p.s.erp));
    } catch {
      // a duplicate appeared at the last moment: fall through and check what really got saved
    }
    if (!stored) {
      const rowsSaved = await Student.find(
        { erp: { $in: newPlans.map((p) => p.s.erp) }, departmentId: faculty.departmentId, 'registrations.eventId': event._id },
        'erp',
      ).lean();
      stored = new Set(rowsSaved.map((r) => r.erp));
    }
    newPlans.forEach((p) =>
      stored.has(p.s.erp) ? markSaved(p) : reject(p.i, 'Could not be saved because this ERP, enrollment or email was just registered by someone else.'),
    );
  }

  // 5b. existing students get one more registration (guarded: skipped if somebody changed them meanwhile)
  await Promise.all(
    oldPlans.map(async (p) => {
      const guard = { _id: p.existing._id, ...(p.existing.updatedAt ? { updatedAt: p.existing.updatedAt } : {}) };
      const result = await Student.updateOne(guard, { $set: { registrations: [...p.existing.registrations, registration] } });
      result.matchedCount ? markSaved(p) : reject(p.i, 'This student was just changed by someone else. Please try again.');
    }),
  );

  let saved = done.length;
  let used = done.filter((p) => !p.joinOnly).length;

  // 5c. put the saved students into the team; if it filled up meanwhile, undo this request's registrations
  if (team && done.length) {
    const ids = done.map((p) => p.existing?._id ?? p.id);
    const added = await addMembers(team, ids, faculty).catch((e) => { if (e.code === 11000) return false; throw e; });
    if (!added) {
      const fresh = done.filter((p) => !p.joinOnly);
      await Student.deleteMany({ _id: { $in: fresh.filter((p) => !p.existing).map((p) => p.id) } });
      await Student.updateMany(
        { _id: { $in: fresh.filter((p) => p.existing).map((p) => p.existing._id) } },
        { $pull: { registrations: { eventId: event._id } } },
      );
      done.forEach((p) => { results[p.i].ok = false; reject(p.i, 'The team just changed (it may be full). Refresh and try again.'); });
      saved = 0;
      used = 0;
    }
  }

  // Seats that were claimed but not used go back
  await releaseSeats(event._id, faculty.departmentId, seated.length - used);

  return { saved, results, seats: { seats: seat?.seats ?? 0, free: free - used } };
};
