/** A member of the organising team (Volunteers, Tech Team...). */
import { Schema, model } from 'mongoose';
import { isEmail, isPhone, MSG } from '../utils/validators.js';

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, validate: { validator: isEmail, message: MSG.email } },
    phone: { type: String, required: true, validate: { validator: isPhone, message: MSG.phone } },
    teamCategory: { type: String, required: true, trim: true, index: true },   // name of an admin-managed TeamCategory
    position: String,
  },
  { timestamps: true, versionKey: false },
);

export default model('TeamMember', schema);
