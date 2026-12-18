import { WAREHOUSE_STATUS } from '../config/constants.js';
import { dayKey } from '../utils/dates.js';

// Warehouse agreement: how often the warehouse agreed with the agent's issue report.
//
// For every product that was sent to the warehouse:
//   - the score goes to the agent who sent it (latest "Sent to Warehouse" change). If that was
//     not an agent (e.g. an admin changed the status), the assigned agent, else the creator.
//   - checked  = the warehouse saved a verdict; agreed = the verdict was "Yes, issue is correct"
//     (this covers both "issue confirmed" and "no-issue confirmed").
//   - waiting  = still at the warehouse with no verdict yet (not counted in the rate).
//   - a verdict counts on the day it was saved (CheckedAt); waiting counts on the day it was sent.
// Only the latest verdict exists per product (the Sheet keeps one check per product).

const blank = () => ({ agreed: 0, checked: 0, waiting: 0, rate: null });
const rateOf = (s) => ({ ...s, rate: s.checked ? Math.round((s.agreed / s.checked) * 100) : null });

// ReportID -> latest "Sent to Warehouse" status-history row.
export function latestSends(history) {
  const sentOf = new Map();
  for (const h of history) {
    if (h.ToStatus !== WAREHOUSE_STATUS) continue;
    const prev = sentOf.get(h.ReportID);
    if (!prev || String(h.ChangedAt) > String(prev.ChangedAt)) sentOf.set(h.ReportID, h);
  }
  return sentOf;
}

// The agent a warehouse verdict is credited to: whoever sent it, if that was an agent;
// otherwise the assigned agent, else the creator.
export const agentOf = (report, sent, isAgent) =>
  (sent && isAgent(sent.ChangedBy) ? sent.ChangedBy : report.AssignedAgent || report.CreatedBy);

// YYYY-MM-DD range test for a timestamp (no bound = open).
export const rangeTest = (from, to) => (stamp) => {
  const d = dayKey(stamp);
  return !!d && (!from || d >= from) && (!to || d <= to);
};

// checkedBy: count only verdicts saved by this person (a warehouse login sees its own checks).
export function computeAgreement({ reports, checks, history, isAgent, from, to, checkedBy }) {
  const inRange = rangeTest(from, to);
  const checkOf = new Map(checks.map((c) => [c.ReportID, c]));
  const sentOf = latestSends(history);

  const overall = blank();
  const byAgent = new Map();
  const add = (agentId, key) => {
    overall[key] += 1;
    if (!agentId) return;
    if (!byAgent.has(agentId)) byAgent.set(agentId, blank());
    byAgent.get(agentId)[key] += 1;
  };

  for (const r of reports) {
    const sent = sentOf.get(r.ReportID);
    const check = checkOf.get(r.ReportID);
    const verdict = check?.IssueValid;
    const atWarehouse = r.HandlingStatus === WAREHOUSE_STATUS;
    if (!sent && !verdict && !atWarehouse) continue; // never went to the warehouse

    const agent = agentOf(r, sent, isAgent);
    if (verdict === 'Yes' || verdict === 'No') {
      if (!inRange(check.CheckedAt)) continue;
      if (checkedBy && check.CheckedBy !== checkedBy) continue; // someone else's check
      add(agent, 'checked');
      if (verdict === 'Yes') add(agent, 'agreed');
    } else if (atWarehouse) {
      if (!inRange(sent?.ChangedAt || r.UpdatedAt || r.CreatedAt)) continue;
      add(agent, 'waiting');
    }
  }

  return {
    overall: rateOf(overall),
    byAgent: new Map([...byAgent].map(([id, s]) => [id, rateOf(s)])),
  };
}
