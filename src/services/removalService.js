/** Taking one registration away from a student. Shared by faculty removal and replacement approval. */
import Student from '../models/Student.js';
import DeletedStudent from '../models/DeletedStudent.js';
import HttpError from '../utils/httpError.js';

/**
 * Removes the registration (deletes the student when it was the only one) and archives a snapshot.
 * The updatedAt guard makes two people acting together safe. Seats are NOT touched here.
 */
export const dropRegistration = async ({ student, eventId, meta, session }) => {
  const registration = student.registrations.find((r) => String(r.eventId) === String(eventId));
  if (!registration) throw new HttpError(404, 'This student is not registered for that event (it may already be removed).');

  const remaining = student.registrations.filter((r) => r !== registration);
  const guard = { _id: student._id, ...(student.updatedAt && { updatedAt: student.updatedAt }) };
  const changed = remaining.length
    ? (await Student.updateOne(guard, { $set: { registrations: remaining } }, { session })).matchedCount === 1
    : (await Student.deleteOne(guard, { session })).deletedCount === 1;
  if (!changed) throw new HttpError(409, 'This student was just changed by someone else. Refresh the page and try again.');

  const { _id, registrations, createdAt, updatedAt, ...details } = student;
  const [archived] = await DeletedStudent.create(
    [{ ...details, originalId: _id, eventId: registration.eventId, eventName: registration.eventName, category: registration.category, ...meta }],
    { session },
  );
  return { registration, studentRemoved: !remaining.length, archiveId: archived._id };
};
