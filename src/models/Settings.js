/** Platform-wide switches (a single document). */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    registrationOpen: { type: Boolean, default: true },    // students can be added only while true
    leaderboardPublic: { type: Boolean, default: false },  // public leaderboard page on/off
    editableWindowOpen: { type: Boolean, default: false },     // faculty may edit / remove only while true
    replacementWindowOpen: { type: Boolean, default: false },  // faculty may request replacements
    termsText: { type: String, default: '' },                  // Faculty Terms & Conditions
    termsVersion: { type: Number, default: 0 },                // 0 = nothing published yet
  },
  { timestamps: true, versionKey: false },
);

export default model('Settings', schema);
