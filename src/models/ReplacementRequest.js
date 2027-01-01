import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    facultyId: { type: Schema.Types.ObjectId, ref: 'Faculty', index: true },
    departmentId: Schema.Types.ObjectId,
    eventId: Schema.Types.ObjectId,
    eventName: String,
    oldStudentId: Schema.Types.ObjectId,
    oldStudent: { name: String, erp: String },
    newStudentData: { name: String, erp: String, enrollment: String, email: String, phone: String },
    proofId: { type: Schema.Types.ObjectId, ref: 'ProofImage' },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
    rejectionReason: String,
    reviewedBy: String,
    reviewedAt: Date,
  },
  { timestamps: true, versionKey: false },
);

schema.index({ status: 1, createdAt: -1 });
schema.index({ departmentId: 1, status: 1 });
schema.index({ oldStudentId: 1, eventId: 1 }, { unique: true, partialFilterExpression: { status: 'PENDING' } });

export default model('ReplacementRequest', schema);
