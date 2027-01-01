import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    endpoint: { type: String, required: true, unique: true },
    keys: { p256dh: String, auth: String },
    studentId: { type: Schema.Types.ObjectId, index: true },   // empty for visitors
  },
  { timestamps: true, versionKey: false },
);

export default model('PushSubscription', schema);
