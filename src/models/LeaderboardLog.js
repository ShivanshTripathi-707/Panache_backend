/** Audit trail: who changed which marks and when. Stored only, never shown. */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  { kind: String, targetId: String, targetName: String, day: Number, score: Number, op: String, by: String },
  { timestamps: true, versionKey: false },
);

export default model('LeaderboardLog', schema);
