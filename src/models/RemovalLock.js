/** Events a student was removed from: they can never be added back to these. Keyed by ERP (survives re-creation). */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    erp: { type: String, required: true, unique: true },
    enrollment: { type: String, index: true },
    removedFromEventIds: [Schema.Types.ObjectId],
  },
  { versionKey: false },
);

export default model('RemovalLock', schema);
