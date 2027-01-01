/** Audit trail of admin "shift" actions: who moved which student from which event to which, and WHY (reason is mandatory). */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    studentId: Schema.Types.ObjectId,
    studentName: String,
    erp: String,
    department: String,
    fromEventId: Schema.Types.ObjectId,
    fromEventName: String,
    toEventId: Schema.Types.ObjectId,
    toEventName: String,
    reason: { type: String, required: true },
    by: { type: String, default: 'admin' },
  },
  { timestamps: true, versionKey: false },
);

export default model('ShiftLog', schema);
