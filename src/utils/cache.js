/**
 * utils/cache.js
 * Tiny in-memory cache for data that is read very often and changes rarely
 * (departments, events, settings...). It removes most repeated database reads.
 * Each server instance has its own cache; every entry expires on its own (ttl).
 */
import Department from '../models/Department.js';
import Event from '../models/Event.js';
import TeamMember from '../models/TeamMember.js';
import TeamCategory from '../models/TeamCategory.js';
import Settings from '../models/Settings.js';

const store = new Map();

/** Returns the cached value for `key`, or runs `load()` and remembers the result for `ttl` ms. */
export const memo = async (key, ttl, load) => {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.data;

  const data = await load();
  store.set(key, { data, expires: Date.now() + ttl });
  return data;
};

/** Forgets cached keys. Call after any write that changes that data. */
export const bust = (...keys) => keys.forEach((key) => store.delete(key));

export const getDepartments = () =>
  memo('dept', 60_000, () =>
    Department.find({}, 'name maxCategories facultyLoginAllowed allowSameCategory').sort('name').lean(),
  );

export const getEvents = () => memo('events', 60_000, () => Event.find().lean());

export const getTeam = () =>
  memo('team', 60_000, () =>
    TeamMember.find({}, 'name phone teamCategory position -_id').sort('teamCategory name').lean(),
  );

export const getTeamCategories = () =>
  memo('tcat', 60_000, () => TeamCategory.find().sort('createdAt').lean());

const DEFAULT_SETTINGS = {
  registrationOpen: true, leaderboardPublic: false, editableWindowOpen: false,
  replacementWindowOpen: false, termsText: '', termsVersion: 0,
};

export const getSettings = () =>
  memo('settings', 10_000, async () => ({ ...DEFAULT_SETTINGS, ...(await Settings.findOne().lean()) }));
