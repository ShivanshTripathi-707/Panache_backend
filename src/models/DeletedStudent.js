/**
 * Archive of removed registrations / students (one row per removal, with a snapshot of the details).
 * Kept so nothing is ever lost; shown in the faculty "Deleted" tab.
 */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    originalId: Schema.Types.ObjectId,
    departmentId: { type: Schema.Types.ObjectId, index: true },
  },
  { strict: false, timestamps: true },
);

schema.index({ createdAt: -1 });
schema.index({ departmentId: 1, createdAt: -1 });

export default model('DeletedStudent', schema);
