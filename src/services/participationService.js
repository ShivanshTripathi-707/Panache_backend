/**
 * services/participationService.js
 * ONE place that decides whether a student may take part in one more event.
 *
 * Normal department (limit N):  at most N categories, one event per category.
 * "Special" department (limit N): at most N events, they may all be from the same category.
 * Special EVENTS never count: a student can join them in addition to the limit above.
 */
import { getEvents } from '../utils/cache.js';

/** ids (as text) of all special events, from the cached event list. */
export const getSpecialIds = async () =>
  new Set((await getEvents()).filter((e) => e.isSpecial).map((e) => String(e._id)));

/**
 * @param {object} args
 * @param {Array}  args.registrations  what the student already has (without the registration being replaced)
 * @param {object} args.event          the event to join
 * @param {object} args.department     { maxCategories, allowSameCategory }
 * @param {Set}    args.specialIds     from getSpecialIds()
 * @returns {string|null} a sentence explaining the problem, or null when it is allowed
 */
export const participationProblem = ({ registrations, event, department, specialIds }) => {
  if (registrations.some((r) => String(r.eventId) === String(event._id))) {
    return `Already registered for ${event.name}.`;
  }

  // special events are extra: no category rules apply
  if (specialIds.has(String(event._id))) return null;

  const regular = registrations.filter((r) => !specialIds.has(String(r.eventId)));
  const limit = department.maxCategories ?? 2;

  if (department.allowSameCategory) {
    return regular.length >= limit
      ? `Already registered in ${regular.length} events. Your department allows ${limit} (special events are not counted).`
      : null;
  }

  const sameCategory = regular.find((r) => r.category === event.category);
  if (sameCategory) {
    return `Already has an event in the ${event.category} category (${sameCategory.eventName}). Only one event per category is allowed.`;
  }
  if (regular.length >= limit) {
    return `Already registered in ${regular.length} categories. Your department allows ${limit} (special events are not counted).`;
  }
  return null;
};
