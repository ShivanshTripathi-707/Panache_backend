/** Admin: events (add / edit / delete). An event that still has students cannot be deleted. */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import Event from '../../models/Event.js';
import EventSeat from '../../models/EventSeat.js';
import Student from '../../models/Student.js';
import { bust } from '../../utils/cache.js';
import { pick, str, upper } from '../../utils/helpers.js';
import env from '../../config/env.js';
import HttpError from '../../utils/httpError.js';
import EventTeam from '../../models/EventTeam.js';
import Attendance from '../../models/Attendance.js';
import audit, { diff } from '../../utils/audit.js';

const FIELDS = ['name', 'category', 'date', 'time', 'venue', 'hostName', 'isSpecial', 'startsAt', 'isTeamEvent', 'teamSize'];

const format = (date, options) => new Intl.DateTimeFormat('en-GB', { timeZone: env.eventTz, ...options }).format(date).toUpperCase();

/** Uppercases text and derives the display date / time from `startsAt`. */
const clean = (body) => {
  const data = pick(body, FIELDS);
  for (const key of ['name', 'date', 'time', 'venue', 'hostName']) if (data[key] !== undefined) data[key] = upper(data[key]);
  if (!data.startsAt) delete data.startsAt;   // an empty picker never erases a saved time
  if (data.startsAt) {
    const start = new Date(data.startsAt);
    if (Number.isNaN(start.getTime())) throw new HttpError(400, 'Choose a valid date and time.');
    data.startsAt = start;
    data.date = format(start, { day: 'numeric', month: 'short', year: 'numeric' });
    data.time = format(start, { hour: 'numeric', minute: '2-digit', hour12: true });
  }
  if (data.isTeamEvent !== undefined) {
    data.isTeamEvent = Boolean(data.isTeamEvent);
    data.teamSize = data.isTeamEvent ? Number(data.teamSize) : 1;
    if (data.isTeamEvent && !(Number.isInteger(data.teamSize) && data.teamSize >= 2 && data.teamSize <= 100)) {
      throw new HttpError(400, 'Team size must be a whole number from 2 to 100.');
    }
  }
  return data;
};

const log = (req, action, e, changes) => audit(req, { module: 'ADMIN', action, targetType: 'Event', targetId: e._id, targetLabel: `${e.category}: ${e.name}`, changes });

export const create = wrap(async (req, res) => {
  const data = clean(req.body);
  if (!str(data.category)) return res.status(400).json({ message: 'Please select a category (Panache, Pratistha or Pragati).' });

  const event = await Event.create(data);
  bust('events');
  log(req, 'CREATED', event);
  res.status(201).json(event);
});

export const update = wrap(async (req, res) => {
  const { id } = req.params;
  const data = clean(req.body || {});
  const current = await Event.findById(id, FIELDS.join(' ')).lean();
  if (!current) return res.status(404).json({ message: 'Event not found.' });

  // Turning "special" on / off changes how students are counted, so it is blocked once students are registered
  if ('isSpecial' in data && Boolean(current.isSpecial) !== Boolean(data.isSpecial)) {
    const registered = await Student.countDocuments({ 'registrations.eventId': id });
    if (registered) return res.status(409).json({ message: `Cannot change special / regular: ${registered} student(s) are already registered for this event.` });
  }
  if ('isTeamEvent' in data && (data.isTeamEvent !== Boolean(current.isTeamEvent) || data.teamSize !== current.teamSize)) {
    // a new size must still hold every existing team; turning teams off needs no teams at all
    const tooBig = await EventTeam.exists({ eventId: id, ...(data.isTeamEvent && { [`members.${data.teamSize}`]: { $exists: true } }) });
    if (tooBig) return res.status(409).json({ message: 'Existing teams do not allow this team setting.' });
  }
  // a new start time gets a new reminder
  if (data.startsAt && +data.startsAt !== +new Date(current.startsAt ?? 0)) data.reminderSentAt = null;

  const event = await Event.findByIdAndUpdate(id, data, { new: true, runValidators: true, lean: true });
  if (data.teamSize && data.isTeamEvent) await EventTeam.updateMany({ eventId: id }, { maxSize: data.teamSize });
  bust('events');
  const { startsAt: a, ...was } = current;
  const { startsAt: b, reminderSentAt, ...now } = data;
  log(req, 'EDITED', event, diff({ ...was, startsAt: a?.toISOString?.() }, { ...now, ...(b && { startsAt: b.toISOString() }) }));
  res.json(event);
});

export const remove = wrap(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid request.' });

  const registered = await Student.countDocuments({ 'registrations.eventId': id });
  if (registered) {
    return res.status(409).json({ message: `Cannot delete this event: ${registered} student(s) are registered for it. Shift or remove them first.` });
  }

  const event = await Event.findByIdAndDelete(id).lean();
  await Promise.all([EventSeat.deleteMany({ event: id }), EventTeam.deleteMany({ eventId: id }), Attendance.deleteMany({ eventId: id })]);
  bust('events');
  if (event) log(req, 'DELETED', event);
  res.json({ ok: true });
});
