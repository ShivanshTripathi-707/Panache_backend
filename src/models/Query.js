/** A question sent from the public "Query" page. */
import { Schema, model } from 'mongoose';
import { isEmail, MSG } from '../utils/validators.js';

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, validate: { validator: isEmail, message: MSG.email } },
    role: { type: String, enum: ['Faculty', 'Student'], required: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['new', 'resolved'], default: 'new', index: true },
  },
  { timestamps: true, versionKey: false },
);

schema.index({ createdAt: -1 });

export default model('Query', schema);
