/**
 * services/seatService.js
 * Seat accounting for (event, department). Every change is a single atomic update,
 * so two faculty saving at the same moment can never exceed the seat limit.
 */
import EventSeat from '../models/EventSeat.js';

/** The seat row for one department in one event (or null when no seats were allotted). */
export const getSeatRow = (eventId, departmentId) =>
  EventSeat.findOne({ event: eventId, department: departmentId }).lean();

/** Takes `count` seats, but only if that many are still free. Returns true / false. */
export const claimSeats = async (eventId, departmentId, count) => {
  const result = await EventSeat.updateOne(
    { event: eventId, department: departmentId, free: { $gte: count } },
    { $inc: { free: -count } },
  );
  return result.matchedCount === 1;
};

/** Gives seats back (after a delete, a shift or a failed save). */
export const releaseSeats = async (eventId, departmentId, count = 1) => {
  if (count > 0) {
    await EventSeat.updateOne({ event: eventId, department: departmentId }, { $inc: { free: count } });
  }
};

/** Gives many seats back with ONE database call. pairs = [{ eventId, departmentId }, ...]. */
export const releaseMany = async (pairs) => {
  const counts = new Map();
  for (const { eventId, departmentId } of pairs) {
    if (!eventId || !departmentId) continue;
    const key = `${eventId}:${departmentId}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  if (!counts.size) return;

  const ops = [...counts].map(([key, count]) => {
    const [event, department] = key.split(':');
    return { updateOne: { filter: { event, department }, update: { $inc: { free: count } } } };
  });
  await EventSeat.bulkWrite(ops);
};
