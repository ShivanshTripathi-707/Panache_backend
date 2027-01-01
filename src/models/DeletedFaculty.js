/** Archive of removed faculty (free-form copy of the original document). */
import { Schema, model } from 'mongoose';

export default model('DeletedFaculty', new Schema({ originalId: Schema.Types.ObjectId }, { strict: false, timestamps: true }));
