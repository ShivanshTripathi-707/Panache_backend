/**
 * A student. ERP, enrollment and email are each unique.
 * A student can hold several registrations (one event per category, up to the department's category limit).
 */
import { Schema, model } from 'mongoose';
import { CATS } from './Event.js';
import { isEmail, isPhone, isDigits, ENROLLMENT_RE, MSG } from '../utils/validators.js';

/** One event the student is registered for. */
const registrationSchema = new Schema(
  {
    category: { type: String, enum: CATS },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    eventName: String,
    attendance: { type: String, enum: ['Unmarked', 'Present', 'Absent'], default: 'Unmarked' },
    addedBy: { type: Schema.Types.ObjectId, ref: 'Faculty' },   // which faculty registered this event (stored only, never shown)
  },
  { _id: false },
);

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    enrollment: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      uppercase: true,
      validate: { validator: (v) => ENROLLMENT_RE.test(v), message: MSG.enrollment },
    },
    erp: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      validate: { validator: (v) => isDigits(v, 20), message: MSG.erp },
    },
    email: {
      type: String,
      unique: true,
      required: true,
      lowercase: true,
      trim: true,
      validate: { validator: isEmail, message: MSG.email },
    },
    phone: { type: String, required: true, validate: { validator: isPhone, message: MSG.phone } },

    department: String,                                                     // department name (for display)
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },       // department id (for seats + faculty views)
    addedByFaculty: { type: Schema.Types.ObjectId, ref: 'Faculty', index: true },   // first faculty who added the student (stored only)
    addedByFacultyName: String,
    registrations: [registrationSchema],

    welcomeEmailSent: { type: Boolean, default: false },
    welcomeEmailSentAt: Date,
    welcomeEmailAttempts: { type: Number, default: 0 },   // failed tries go to the back of the queue
    welcomeClaim: String,                                  // which batch is sending right now
    welcomeClaimAt: Date,
  },
  { timestamps: true, versionKey: false },
);

// "Players of event X in my department" and "events of this department" lookups
schema.index({ departmentId: 1, 'registrations.eventId': 1 });
schema.index({ 'registrations.eventId': 1 });
// next batch of welcome emails
schema.index({ welcomeEmailSent: 1, welcomeEmailAttempts: 1, createdAt: 1 });
schema.index({ welcomeClaim: 1 }, { sparse: true });

export default model('Student', schema);
