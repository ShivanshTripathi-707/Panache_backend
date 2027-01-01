/**
 * services/facultyService.js
 * Clean / check / build faculty records. Manual add, bulk add, Google Form and Pending-approve
 * all use these, so a faculty record has the same shape however it arrived.
 */
import bcrypt from 'bcryptjs';
import { str, upper } from '../utils/helpers.js';
import { isEmail, isPhone, MSG } from '../utils/validators.js';

/** Trims / lower-cases the raw input. The phone is NOT altered: it must already be 10 digits. */
export const cleanFaculty = (input) => ({
  name: upper(input.name),
  email: str(input.email).toLowerCase(),
  phone: str(input.phone),
  password: String(input.password ?? ''),
});

/** Returns a message when something is wrong, or null when the row is fine. */
export const checkFaculty = (row) => {
  if (!row.name) return 'Name is missing.';
  if (!isEmail(row.email)) return MSG.email;
  if (!isPhone(row.phone)) return MSG.phone;
  if (row.password.length < 6) return 'Password needs at least 6 characters.';
  return null;
};

/** Builds the document to store (hashes the password, sets every default explicitly). */
export const buildFaculty = async (row, departmentId, source) => ({
  name: row.name,
  email: row.email,
  phone: row.phone,
  department: departmentId,
  passwordHash: await bcrypt.hash(row.password, 10),
  isActive: true,
  canAccessLeaderboard: false,
  source,
});
