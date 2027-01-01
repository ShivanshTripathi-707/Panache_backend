/** A college department, managed by the admin. */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    name: { type: String, unique: true, required: true, trim: true },
    maxCategories: { type: Number, enum: [1, 2, 3], default: 2 },   // how many categories one student may play in
    facultyLoginAllowed: { type: Boolean, default: true },
    // "Special" department: its students may pick ALL their events from the same category (limit = number of events)
    allowSameCategory: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false },
);

export default model('Department', schema);
