/**
 * Leaderboard entry: one per department.
 * Marks are stored per day (days.d1, d2, d3). They are NEVER sent to the public.
 */
import { Schema, model } from 'mongoose';

const breakdownRow = new Schema(
  {
    sourceType: { type: String, enum: ['EVENT', 'MANUAL'], default: 'MANUAL' },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    label: String,
    points: Number,
    key: String,     // rows saved by earlier versions used key / value; still read, no longer written
    value: Number,
  },
  { _id: false },
);

const schema = new Schema(
  {
    kind: { type: String, enum: ['department', 'group'], required: true },   // 'group' rows are legacy and ignored
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    days: { d1: Number, d2: Number, d3: Number },                      // day totals = sum of that day's breakdown (computed by the server)
    // Day-wise breakdown. Written and seen only inside the leaderboard panel.
    breakdown: {
      d1: { type: [breakdownRow], default: undefined },
      d2: { type: [breakdownRow], default: undefined },
      d3: { type: [breakdownRow], default: undefined },
    },
    eliminated: { type: Boolean, default: false },                     // eliminated entries get no rank
  },
  { timestamps: true, versionKey: false },
);

schema.index({ department: 1 }, { unique: true, sparse: true });   // one standing per department

export default model('Standing', schema);
