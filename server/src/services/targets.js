import { WAREHOUSE_STATUS } from '../config/constants.js';
import { dayKey } from '../utils/dates.js';
import { agentOf } from './agreement.js';

// Daily targets.
//   Agent:     products sent to the warehouse that day (sending needs status + issue report +
//              video, so these are completed products). Each product counts once, on the day it
//              was FIRST sent, for the agent who sent it.
//   Warehouse: first checks saved that day, for the person who saved them. Corrections never
//              count again.

export const TARGET_ROLES = ['agent', 'warehouse'];
export const defaultKey = (role) => `default:${role}`;
export const userKey = (id) => `user:${id}`;

const toNumber = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

// The target that applies to someone: their own number, else their role's default, else none.
export function effectiveTarget(targets, person) {
  const byKey = new Map(targets.map((t) => [t.Key, t]));
  const own = toNumber(byKey.get(userKey(person.id))?.DailyTarget);
  if (own) return { target: own, personal: true };
  return { target: toNumber(byKey.get(defaultKey(person.role))?.DailyTarget), personal: false };
}

// Agent id -> products first sent to the warehouse on `day`.
export function countSends({ reports, history, isAgent, day }) {
  const firstSend = new Map();
  for (const h of history) {
    if (h.ToStatus !== WAREHOUSE_STATUS) continue;
    const prev = firstSend.get(h.ReportID);
    if (!prev || String(h.ChangedAt) < String(prev.ChangedAt)) firstSend.set(h.ReportID, h);
  }
  const counts = new Map();
  for (const r of reports) {
    const first = firstSend.get(r.ReportID);
    if (!first || dayKey(first.ChangedAt) !== day) continue;
    const agent = agentOf(r, first, isAgent);
    counts.set(agent, (counts.get(agent) || 0) + 1);
  }
  return counts;
}

// Warehouse user id -> first checks saved on `day`. The first check is the CheckHistoryWarehouse
// row with FromValid empty; checks saved before that row existed fall back to CheckedBy/CheckedAt
// (only when they were never corrected, because a correction overwrites those).
export function countFirstChecks({ checks, checkHistory, day }) {
  const first = new Map();
  const touched = new Set();
  for (const h of checkHistory) {
    touched.add(h.ReportID);
    if (h.FromValid) continue;
    const prev = first.get(h.ReportID);
    if (!prev || String(h.ChangedAt) < String(prev.ChangedAt)) first.set(h.ReportID, h);
  }
  const counts = new Map();
  for (const c of checks) {
    if (!c.IssueValid) continue;
    const row = first.get(c.ReportID);
    const by = row ? row.ChangedBy : !touched.has(c.ReportID) ? c.CheckedBy : '';
    const at = row ? row.ChangedAt : !touched.has(c.ReportID) ? c.CheckedAt : '';
    if (!by || dayKey(at) !== day) continue;
    counts.set(by, (counts.get(by) || 0) + 1);
  }
  return counts;
}
