import { Router } from 'express';
import { z } from 'zod';
import { store } from '../services/store/index.js';
import { listPeople } from '../services/accounts/index.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireRole } from '../middleware/auth.js';
import { nowStamp, todayKey } from '../utils/dates.js';
import { TARGET_ROLES, defaultKey, userKey, effectiveTarget, countSends, countFirstChecks } from '../services/targets.js';

// Daily targets: admins set them (a default per role, optional per person); agents and
// warehouse users see their own progress for today.

const router = Router();

// Tabs that may not exist yet on an older Sheet (npm run sheet:init creates them).
const safe = (promise, what) => promise.catch((err) => {
  console.error(`Reading ${what} failed:`, err.message);
  return null;
});

// Today's done counts for everyone, from the data already in the Sheet.
async function todayCounts(users) {
  const day = todayKey();
  const agentIds = new Set(users.filter((u) => u.role === 'agent').map((u) => u.id));
  const [reports, history, checks, checkHistory] = await Promise.all([
    store.listReports(), store.listStatusHistory(),
    safe(store.listWarehouseChecks(), 'WarehouseChecks'), safe(store.listCheckHistory(), 'CheckHistoryWarehouse'),
  ]);
  return {
    day,
    sends: countSends({ reports, history, isAgent: (id) => agentIds.has(id), day }),
    checks: countFirstChecks({ checks: checks || [], checkHistory: checkHistory || [], day }),
  };
}

const doneFor = (counts, person) => (person.role === 'agent' ? counts.sends : counts.checks).get(person.id) || 0;

// GET /api/targets/me -> { role, target, personal, done, day }. Admins have no target.
router.get('/me', asyncHandler(async (req, res) => {
  if (!TARGET_ROLES.includes(req.user.role)) return res.json({ role: req.user.role, target: null });
  const [targets, users] = await Promise.all([safe(store.listTargets(), 'DailyTargets'), listPeople()]);
  const me = { id: req.user.id, role: req.user.role };
  const { target, personal } = effectiveTarget(targets || [], me);
  if (!target) return res.json({ role: me.role, target: null });
  const counts = await todayCounts(users);
  res.json({ role: me.role, target, personal, done: doneFor(counts, me), day: counts.day });
}));

// GET /api/targets (admin) -> defaults plus every active agent / warehouse user with today's progress.
router.get('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const [targets, users] = await Promise.all([safe(store.listTargets(), 'DailyTargets'), listPeople()]);
  const rows = targets || [];
  const counts = await todayCounts(users);
  const byKey = new Map(rows.map((t) => [t.Key, t]));
  const defaults = Object.fromEntries(TARGET_ROLES.map((r) => [r, parseInt(byKey.get(defaultKey(r))?.DailyTarget, 10) || null]));
  const people = users
    .filter((u) => TARGET_ROLES.includes(u.role) && u.status === 'active')
    .map((u) => {
      const { target, personal } = effectiveTarget(rows, u);
      return {
        id: u.id, name: u.name, role: u.role,
        override: parseInt(byKey.get(userKey(u.id))?.DailyTarget, 10) || null,
        target, personal, done: doneFor(counts, u),
      };
    })
    .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
  res.json({ day: counts.day, tabMissing: targets === null, defaults, people });
}));

// PUT /api/targets (admin) { role, userId?, target }: set a role default (no userId) or a
// person's own number. target null / empty removes it (person -> back to the default).
const setSchema = z.object({
  role: z.enum(['agent', 'warehouse']),
  userId: z.string().trim().max(100).optional(),
  target: z.union([z.number().int().min(1, 'Target: at least 1').max(1000, 'Target: at most 1000'), z.null()]),
});
router.put('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const input = setSchema.parse(req.body);
  if (input.userId) {
    const person = (await listPeople()).find((u) => u.id === input.userId);
    if (!person || person.role !== input.role) throw new HttpError(400, 'Unknown person for this role');
  }
  const key = input.userId ? userKey(input.userId) : defaultKey(input.role);
  try {
    if (input.target === null) await store.deleteTarget(key);
    else await store.setTarget(key, { Role: input.role, UserID: input.userId || '', DailyTarget: String(input.target), UpdatedBy: req.user.id, UpdatedAt: nowStamp() });
  } catch (err) {
    console.error('Saving the daily target failed:', err.message);
    throw new HttpError(502, 'Could not save the target. If the DailyTargets tab is missing, run npm run sheet:init in the server folder.');
  }
  res.json({ ok: true });
}));

export default router;
