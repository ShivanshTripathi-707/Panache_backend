/** Failed-login counter (3 attempts, then a 30 minute lock). Rows delete themselves (TTL index on expiresAt). */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    identifier: { type: String, index: true },   // e.g. "faculty_login:someone@college.edu"
    attempts: { type: Number, default: 0 },
    lockedUntil: Date,
    expiresAt: { type: Date, index: { expires: 0 } },
  },
  { timestamps: true, versionKey: false },
);

export default model('LoginAttempt', schema);
