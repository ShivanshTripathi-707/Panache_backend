/** Public feed (also the history of push messages). Old entries delete themselves after 60 days. */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    audience: { type: String, enum: ['EVENT', 'LEADERBOARD', 'PUBLIC'], default: 'PUBLIC' },
    eventId: Schema.Types.ObjectId,
    title: { type: String, required: true, maxlength: 120 },
    body: { type: String, required: true, maxlength: 600 },
    sentAt: { type: Date, default: Date.now, index: { expires: '60d' } },
  },
  { versionKey: false },
);

export default model('Notification', schema);
