/** A faculty member. The college email is the login and is unique. */
import { Schema, model } from 'mongoose';
import { isEmail, isPhone, MSG } from '../utils/validators.js';

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      unique: true,
      required: true,
      lowercase: true,
      trim: true,
      validate: { validator: isEmail, message: MSG.email },
    },
    phone: { type: String, validate: { validator: isPhone, message: MSG.phone } },
    department: { type: Schema.Types.ObjectId, ref: 'Department' },
    passwordHash: { type: String, required: true },
    canAccessLeaderboard: { type: Boolean, default: false },
    // panel access delegated by the admin (everything is off by default)
    permissions: {
      canAccessAttendancePanel: { type: Boolean, default: false },
      canAccessTeamPanel: { type: Boolean, default: false },
      canHandleReplacements: { type: Boolean, default: false },
    },
    isActive: { type: Boolean, default: true },
    // single-device login
    activeSessionId: { type: String, default: null },
    sessionCreatedAt: Date,
    sessionExpiresAt: Date,
    deviceLabel: String,
    termsAcceptedVersion: { type: Number, default: 0 },
    termsAcceptedAt: Date,
    source: { type: String, enum: ['admin', 'google_form'], default: 'admin' },
  },
  { timestamps: true, versionKey: false },
);

export default model('Faculty', schema);
