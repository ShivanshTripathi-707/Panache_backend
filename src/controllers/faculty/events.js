/**
 * Faculty events.
 *  GET /faculty/events                    : all events + THIS department's seats for each (2 queries)
 *  GET /faculty/events/:eventId/players   : students of this department registered in one event
 */
import mongoose from 'mongoose';
import wrap from '../../utils/wrap.js';
import EventSeat from '../../models/EventSeat.js';
import Student from '../../models/Student.js';
import { getEvents, getSettings } from '../../utils/cache.js';

export const list = wrap(async (req, res) => {
  const faculty = req.faculty;
  const [events, seatRows, settings] = await Promise.all([
    getEvents(),                                                              // cached
    EventSeat.find({ department: faculty.departmentId }, 'event seats free').lean(),
    getSettings(),                                                            // cached
  ]);
  const seatOf = new Map(seatRows.map((row) => [String(row.event), row]));

  res.json({
    name: faculty.name,
    department: faculty.departmentName,
    maxCategories: faculty.maxCategories,
    allowSameCategory: faculty.allowSameCategory,
    registrationOpen: settings.registrationOpen,
    editableOpen: settings.editableWindowOpen,
    replacementOpen: settings.replacementWindowOpen && !settings.editableWindowOpen,
    events: events.map((e) => {
      const row = seatOf.get(String(e._id));
      return {
        _id: e._id, name: e.name, category: e.category, date: e.date, time: e.time, venue: e.venue, hostName: e.hostName, isSpecial: Boolean(e.isSpecial),
        isTeamEvent: Boolean(e.isTeamEvent), teamSize: e.teamSize,
        seats: row?.seats ?? 0,   // total seats of this department
        free: row?.free ?? 0,     // seats still available
      };
    }),
  });
});

export const players = wrap(async (req, res) => {
  const { eventId } = req.params;
  if (!mongoose.isValidObjectId(eventId)) return res.status(400).json({ message: 'Invalid event.' });

  const rows = await Student.find({ departmentId: req.faculty.departmentId, 'registrations.eventId': eventId }, 'name erp enrollment')
    .sort('name')
    .limit(500)
    .lean();
  res.json(rows);
});
