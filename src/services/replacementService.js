/** Replacement requests: create (with proof image) and approve (atomic swap inside a transaction). */
import mongoose from 'mongoose';
import Student from '../models/Student.js';
import EventTeam from '../models/EventTeam.js';
import RemovalLock from '../models/RemovalLock.js';
import ReplacementRequest from '../models/ReplacementRequest.js';
import ProofImage from '../models/ProofImage.js';
import DeletedStudent from '../models/DeletedStudent.js';
import HttpError from '../utils/httpError.js';
import { getEvents, getDepartments } from '../utils/cache.js';
import { participationProblem, getSpecialIds } from './participationService.js';
import { cleanStudentRow, checkStudentRow } from './registrationService.js';
import { dropRegistration } from './removalService.js';

const MAX_IMAGE = 5 * 1024 * 1024;

/** Accepts a data URL and trusts the file's first bytes, not its label. */
const readImage = (dataUrl) => {
  const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!match) throw new HttpError(400, 'Upload a JPEG, PNG or WEBP image showing the written reason.');
  const data = Buffer.from(match[1], 'base64');
  if (data.length > MAX_IMAGE) throw new HttpError(413, 'The image is larger than 5 MB.');

  const mime = data.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg'
    : data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
    : data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP' ? 'image/webp'
    : null;
  if (!mime) throw new HttpError(400, 'The file is not a valid JPEG, PNG or WEBP image.');
  return { data, mime };
};

/** Throws when `data` may not take this event; returns the existing student (or null). */
const checkNewStudent = async (data, event, department, session = null) => {
  // one after another: a transaction session does not allow parallel operations
  const locked = await RemovalLock.exists({ $or: [{ erp: data.erp }, { enrollment: data.enrollment }], removedFromEventIds: event._id }).session(session);
  const student = await Student.findOne({ erp: data.erp }).session(session).lean();
  if (locked) throw new HttpError(409, `The new student was removed from ${event.name} earlier and cannot be added back.`);
  if (student) {
    if (String(student.departmentId) !== String(department._id)) throw new HttpError(409, 'This ERP belongs to a student of another department.');
    if (student.enrollment !== data.enrollment || student.email !== data.email) {
      throw new HttpError(409, 'This ERP is registered with a different enrollment number or email.');
    }
    const problem = participationProblem({ registrations: student.registrations, event, department, specialIds: await getSpecialIds() });
    if (problem) throw new HttpError(409, problem);
  } else if (await Student.exists({ $or: [{ enrollment: data.enrollment }, { email: data.email }] }).session(session)) {
    throw new HttpError(409, 'The enrollment number or email is already used by another student.');
  }
  return student;
};

const context = async (eventId, departmentId) => {
  const event = (await getEvents()).find((e) => String(e._id) === String(eventId));
  const department = (await getDepartments()).find((d) => String(d._id) === String(departmentId));
  if (!event || !department) throw new HttpError(404, 'The event or department no longer exists.');
  return { event, department };
};

export const createRequest = async ({ faculty, body }) => {
  const { oldStudentId, eventId } = body;
  if (!mongoose.isValidObjectId(oldStudentId) || !mongoose.isValidObjectId(eventId)) throw new HttpError(400, 'Select the student and event to replace.');

  const data = cleanStudentRow(body.newStudent);
  const problem = checkStudentRow(data);
  if (problem) throw new HttpError(400, problem);
  const image = readImage(body.proof);

  const { event, department } = await context(eventId, faculty.departmentId);
  const [old, team] = await Promise.all([
    Student.findOne({ _id: oldStudentId, departmentId: faculty.departmentId, 'registrations.eventId': eventId }, 'name erp').lean(),
    EventTeam.findOne({ eventId, 'members.studentId': oldStudentId }, 'members').lean(),
  ]);
  if (!old) throw new HttpError(404, 'That student is not registered for this event.');
  if (old.erp === data.erp) throw new HttpError(400, 'The replacement must be a different student.');
  const member = team?.members.find((m) => String(m.studentId) === String(oldStudentId));
  if (member?.addedByFacultyId && String(member.addedByFacultyId) !== String(faculty.id)) {
    throw new HttpError(403, 'This team member was added by another faculty. Only they can replace this student.');
  }
  await checkNewStudent(data, event, department);

  const proof = await ProofImage.create(image);
  try {
    await ReplacementRequest.create({
      facultyId: faculty.id, departmentId: faculty.departmentId, eventId, eventName: event.name,
      oldStudentId, oldStudent: { name: old.name, erp: old.erp }, newStudentData: data, proofId: proof._id,
    });
    return { eventName: event.name, old, data };
  } catch (e) {
    await ProofImage.deleteOne({ _id: proof._id });
    throw e;
  }
};

/**
 * All or nothing. The seat count does not change (same department, same event).
 *
 * On a replica set (MongoDB Atlas) the swap runs in a transaction. A standalone MongoDB has no
 * transactions (approving used to fail there), so the same ordered steps run and each one records
 * how to undo itself if a later step fails.
 */
let transactions;   // asked once
const supportsTransactions = async () => {
  if (transactions === undefined) {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    transactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
  }
  return transactions;
};

const swap = async (requestId, reviewedBy, session, undo) => {
  const request = await ReplacementRequest.findOneAndUpdate(
    { _id: requestId, status: 'PENDING' },
    { status: 'APPROVED', reviewedBy, reviewedAt: new Date() },
    { session },
  ).lean();
  if (!request) throw new HttpError(409, 'This request was already reviewed.');
  undo.push(() => ReplacementRequest.updateOne({ _id: requestId }, { $set: { status: 'PENDING' }, $unset: { reviewedBy: 1, reviewedAt: 1 } }));

  // 1. validate everything before anything is removed
  const { event, department } = await context(request.eventId, request.departmentId);
  const data = request.newStudentData;
  const old = await Student.findById(request.oldStudentId).session(session).lean();
  if (!old) throw new HttpError(409, 'The student to be replaced no longer exists. Reject this request.');
  const existing = await checkNewStudent(data, event, department, session);

  // 2. remove the old registration (with its archive snapshot)
  const { studentRemoved, archiveId } = await dropRegistration({
    student: old, eventId: request.eventId, session,
    meta: { deletedByRole: 'replacement', replacedByErp: data.erp },
  });
  undo.push(async () => {
    await DeletedStudent.deleteOne({ _id: archiveId });
    // raw insert keeps the original _id and timestamps
    if (studentRemoved) await Student.collection.insertOne(old);
    else await Student.updateOne({ _id: old._id }, { $set: { registrations: old.registrations } });
  });

  // 3. register the new student
  const registration = { category: event.category, eventId: event._id, eventName: event.name, attendance: 'Unmarked', addedBy: request.facultyId };
  let newId = existing?._id;
  if (existing) {
    await Student.updateOne({ _id: existing._id }, { $push: { registrations: registration } }, { session });
    undo.push(() => Student.updateOne({ _id: existing._id }, { $pull: { registrations: { eventId: event._id } } }));
  } else {
    [{ _id: newId }] = await Student.create([{
      ...data, department: department.name, departmentId: department._id,
      addedByFaculty: request.facultyId, registrations: [registration],
    }], { session });
    undo.push(() => Student.deleteOne({ _id: newId }));
  }

  // 4. the team (if any) gets the new student in the old one's place
  await EventTeam.updateOne(
    { eventId: event._id, 'members.studentId': old._id },
    { $set: { 'members.$.studentId': newId, 'members.$.addedByFacultyId': request.facultyId, 'members.$.addedAt': new Date() } },
    { session },
  );
  return request;
};

/** Returns the approved request (for the activity log). */
export const approveRequest = async (requestId, reviewedBy) => {
  if (await supportsTransactions()) {
    let approved;
    await mongoose.connection.transaction(async (session) => { approved = await swap(requestId, reviewedBy, session, []); });
    return approved;
  }
  const undo = [];
  try {
    return await swap(requestId, reviewedBy, null, undo);
  } catch (error) {
    for (const step of undo.reverse()) await step().catch((e) => console.error('replacement rollback failed:', e.message));
    throw error;
  }
};
