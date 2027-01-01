/** Archive of removed team members. */
import { Schema, model } from 'mongoose';

export default model('DeletedTeamMember', new Schema({ originalId: Schema.Types.ObjectId }, { strict: false, timestamps: true }));
