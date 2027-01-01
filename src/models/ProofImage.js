/** Proof images live apart from requests so lists never load them. Stored in MongoDB: host disks are often temporary. */
import { Schema, model } from 'mongoose';

export default model('ProofImage', new Schema({ data: Buffer, mime: String }, { timestamps: true, versionKey: false }));
