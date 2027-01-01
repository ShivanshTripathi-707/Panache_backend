/** One team inside a team event. Members can come from any department. */
import { Schema, model } from 'mongoose';

const member = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    departmentId: Schema.Types.ObjectId,
    addedByFacultyId: Schema.Types.ObjectId,
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const schema = new Schema(
  {
    teamId: { type: String, required: true, unique: true },   // 4 characters, e.g. A7K9
    teamName: { type: String, required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    createdByDepartment: { type: Schema.Types.ObjectId, ref: 'Department' },
    members: [member],
    maxSize: { type: Number, required: true },
  },
  { timestamps: true, versionKey: false },
);

schema.index({ eventId: 1, teamName: 1 }, { unique: true });
// the database itself refuses one student in two teams of the same event
schema.index(
  { eventId: 1, 'members.studentId': 1 },
  { unique: true, partialFilterExpression: { 'members.studentId': { $exists: true } } },
);
schema.index({ 'members.studentId': 1 });

export default model('EventTeam', schema);
