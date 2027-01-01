/**
 * Seats given to ONE department for ONE event (e.g. Computer Science -> Kabaddi -> 7 players).
 * `free` is a live counter. Registering a student takes a seat atomically ($inc -1 only when free >= 1),
 * so the seat limit holds even when many faculty save at the same moment, with no counting queries.
 */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    seats: { type: Number, required: true, min: 0 },   // total seats allotted
    free: { type: Number, required: true, min: 0 },    // seats still available
  },
  { timestamps: true, versionKey: false },
);

schema.index({ event: 1, department: 1 }, { unique: true });   // one row per event + department
schema.index({ department: 1 });                               // "all seats of my department" (faculty page)

export default model('EventSeat', schema);
