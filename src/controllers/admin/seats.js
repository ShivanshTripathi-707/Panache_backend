/**
 * Admin: seats per event per department.
 *  GET /admin/seats/:eventId   -> a row for EVERY department: seats + how many are already filled
 *  PUT /admin/seats/:eventId   -> save the whole table in ONE bulk write (all-or-nothing)
 */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import Event from '../../models/Event.js';
import EventSeat from '../../models/EventSeat.js';
import Student from '../../models/Student.js';
import { getDepartments } from '../../utils/cache.js';
import audit from '../../utils/audit.js';

const MAX_SEATS = 500;
const send = (res, status, message, extra = {}) => res.status(status).json({ message, ...extra });

export const list = wrap(async (req, res) => {
  const { eventId } = req.params;
  if (!mongoose.isValidObjectId(eventId)) return send(res, 400, 'Invalid event.');

  const [event, departments, rows] = await Promise.all([
    Event.findById(eventId, 'name category').lean(),
    getDepartments(),                                                    // cached
    EventSeat.find({ event: eventId }, 'department seats free').lean(),
  ]);
  if (!event) return send(res, 404, 'Event not found.');

  const rowOf = new Map(rows.map((r) => [String(r.department), r]));
  res.json({
    event,
    rows: departments.map((d) => {
      const row = rowOf.get(String(d._id));
      const seats = row?.seats ?? 0;
      return { departmentId: String(d._id), name: d.name, seats, filled: seats - (row?.free ?? 0) };
    }),
  });
});

export const save = wrap(async (req, res) => {
  const { eventId } = req.params;
  if (!mongoose.isValidObjectId(eventId)) return send(res, 400, 'Invalid event.');
  const input = Array.isArray(req.body.seats) ? req.body.seats : [];

  // 4 reads in parallel (departments is cached)
  const [event, departments, existing, registered] = await Promise.all([
    Event.findById(eventId, 'name').lean(),
    getDepartments(),
    EventSeat.find({ event: eventId }).lean(),
    Student.find({ 'registrations.eventId': eventId }, 'departmentId').lean(),
  ]);
  if (!event) return send(res, 404, 'Event not found.');

  const departmentName = new Map(departments.map((d) => [String(d._id), d.name]));
  const currentRow = new Map(existing.map((r) => [String(r.department), r]));
  const alreadyRegistered = new Map();
  registered.forEach((s) => alreadyRegistered.set(String(s.departmentId), (alreadyRegistered.get(String(s.departmentId)) || 0) + 1));

  const operations = [];
  const problems = [];
  const handled = new Set();

  const changes = {};
  for (const item of input) {
    const departmentId = String(item?.departmentId || '');
    const seats = Number(item?.seats);

    if (!departmentName.has(departmentId)) { problems.push('A department in the list no longer exists. Refresh the page.'); continue; }
    if (handled.has(departmentId)) continue;
    handled.add(departmentId);

    const name = departmentName.get(departmentId);
    if (!Number.isInteger(seats) || seats < 0 || seats > MAX_SEATS) {
      problems.push(`${name}: seats must be a whole number between 0 and ${MAX_SEATS}.`);
      continue;
    }

    const row = currentRow.get(departmentId);
    if (seats !== (row?.seats ?? 0)) changes[name] = { from: row?.seats ?? 0, to: seats };
    if (row) {
      const filled = row.seats - row.free;
      if (seats < filled) { problems.push(`${name}: ${filled} student(s) are already registered, so seats cannot be less than ${filled}.`); continue; }
      const change = seats - row.seats;
      if (change !== 0) {
        operations.push({
          updateOne: {
            // when reducing, the guard makes sure the free seats really cover the reduction
            filter: { event: eventId, department: departmentId, ...(change < 0 ? { free: { $gte: -change } } : {}) },
            update: { $inc: { seats: change, free: change } },
          },
        });
      }
    } else if (seats > 0) {
      // first time seats are given: students registered before this feature already use some seats
      const filled = alreadyRegistered.get(departmentId) || 0;
      if (seats < filled) { problems.push(`${name}: ${filled} student(s) are already registered, so seats cannot be less than ${filled}.`); continue; }
      operations.push({
        updateOne: {
          filter: { event: eventId, department: departmentId },
          update: { $setOnInsert: { seats, free: seats - filled } },
          upsert: true,
        },
      });
    }
  }

  // All or nothing: nothing is saved when any row has a problem
  if (problems.length) return send(res, 400, problems[0], { problems });

  if (operations.length) {
    const result = await EventSeat.bulkWrite(operations);
    const applied = (result.matchedCount ?? 0) + (result.upsertedCount ?? 0);
    if (applied < operations.length) return send(res, 409, 'Some seats changed while you were saving. Refresh the page and try again.');
  }
  if (operations.length) audit(req, { module: 'ADMIN', action: 'EDITED', targetType: 'Seats', targetId: eventId, targetLabel: `Seats: ${event.name}`, changes });
  res.json({ ok: true, changed: operations.length });
});
