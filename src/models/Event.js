/** One event (e.g. Kabaddi) inside one of the three categories. */
import { Schema, model } from 'mongoose';

export const CATS = ['Panache', 'Pratistha', 'Pragati'];

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: CATS, required: true, index: true },
    date: String,
    time: String,
    venue: String,
    startsAt: Date,                                   // drives `date` / `time` text and the reminder
    isTeamEvent: { type: Boolean, default: false },
    teamSize: { type: Number, default: 1, min: 1, max: 100 },
    reminderSentAt: { type: Date, default: null },
    hostName: String,
    isSpecial: { type: Boolean, default: false },   // special events do NOT count toward a student's category limit
  },
  { timestamps: true, versionKey: false },
);

schema.index({ startsAt: 1, reminderSentAt: 1 });

export default model('Event', schema);
