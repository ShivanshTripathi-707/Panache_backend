/** Google Form entries whose department did not match any admin department; they wait for admin approval. */
import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    name: String,
    email: { type: String, unique: true, lowercase: true },
    phone: String,
    departmentName: String,
    passwordHash: String,
  },
  { timestamps: true, versionKey: false },
);

export default model('PendingFaculty', schema);
