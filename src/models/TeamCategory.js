/** A team category such as "Discipline Team". Added / renamed / removed by the admin. */
import { Schema, model } from 'mongoose';

export default model(
  'TeamCategory',
  new Schema({ name: { type: String, unique: true, required: true, trim: true } }, { timestamps: true, versionKey: false }),
);
