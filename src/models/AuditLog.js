/** Every change made through any panel. Append only: shown read-only on the monitoring dashboard. */
import { Schema, model } from 'mongoose';

export const MODULES = ['ADMIN', 'FACULTY', 'TEAM', 'LEADERBOARD', 'ATTENDANCE', 'REPLACEMENT'];
export const ACTIONS = ['CREATED', 'EDITED', 'DELETED', 'APPROVED', 'REJECTED', 'LOGIN', 'LOGOUT', 'EMAIL_SENT', 'ATTENDANCE_MARKED'];

const schema = new Schema(
  {
    actorRole: String,
    actorId: String,
    actorName: String,
    departmentId: Schema.Types.ObjectId,
    departmentName: String,
    module: { type: String, enum: MODULES, required: true },
    action: { type: String, enum: ACTIONS, required: true },
    targetType: String,
    targetId: String,
    targetLabel: String,
    changes: Schema.Types.Mixed,
    search: String,   // uppercase text of the people involved, for the name / ERP / enrollment filter
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

schema.index({ createdAt: -1 });
schema.index({ module: 1, createdAt: -1 });
schema.index({ action: 1, createdAt: -1 });
schema.index({ departmentId: 1, createdAt: -1 });

export default model('AuditLog', schema);
