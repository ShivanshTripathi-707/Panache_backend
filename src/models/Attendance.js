import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, required: true },
    studentId: { type: Schema.Types.ObjectId, required: true },
    status: { type: String, enum: ['PRESENT', 'ABSENT'], required: true },
    markedBy: String,
    markedAt: Date,
  },
  { timestamps: true, versionKey: false },
);

schema.index({ eventId: 1, studentId: 1 }, { unique: true });

export default model('Attendance', schema);
