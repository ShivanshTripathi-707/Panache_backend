/**
 * config/db.js
 * Opens ONE pooled MongoDB connection for the whole process.
 */
import mongoose from 'mongoose';
import env from './env.js';

export default () => mongoose.connect(env.mongo, { maxPoolSize: 50 });
