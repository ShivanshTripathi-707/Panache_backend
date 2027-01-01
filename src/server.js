/**
 * server.js
 * Entry point: connect to MongoDB, heal old data, check email, start listening.
 */
import env from './config/env.js';
import connect from './config/db.js';
import app from './app.js';
import { startReminders } from './services/reminderService.js';
import repairData from './services/repairService.js';
import { verifyMail } from './config/mailer.js';

process.on('unhandledRejection', (e) => console.error('unhandled rejection:', e?.message || e));

await connect();
await repairData().catch((e) => console.error('data repair skipped:', e.message));
verifyMail().then((status) => console.log(status));   // printed once so a wrong email setup is obvious

startReminders();
app.listen(env.port, () => console.log(`Panache API on :${env.port}`));
