import { Router } from 'express';
import { z } from 'zod';
import { store } from '../services/store/index.js';
import { accounts } from '../services/accounts/index.js';
import { PRODUCT_TYPES, STATUSES, ISSUE_CATEGORIES, NEW_ISSUE_CATEGORIES, missingSteps } from '../config/constants.js';
import { asyncHandler } from '../middleware/errors.js';
import { dayKey, todayKey } from '../utils/dates.js';

// Admin section (admins only; mounted behind requireRole('admin')).
// GET /api/admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD
// Reports count in the period by the day they were created ("tested" = a report was created).
// The tester is the assigned agent (falls back to the creator).

const router = Router();
const dayParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();

const DAY_MS = 86_400_000;
const toDate = (ymd) => new Date(`${ymd}T00:00:00Z`);
const toYmd = (d) => d.toISOString().slice(0, 10);

// The period just before [from, to] with the same number of days, for trends.
function previousPeriod(from, to) {
  if (!from || !to) return null;
  const days = Math.round((toDate(to) - toDate(from)) / DAY_MS) + 1;
  return {
    from: toYmd(new Date(toDate(from).getTime() - days * DAY_MS)),
    to: toYmd(new Date(toDate(from).getTime() - DAY_MS)),
  };
}

const inRange = (stamp, from, to) => {
  const d = dayKey(stamp);
  return !!d && (!from || d >= from) && (!to || d <= to);
};

router.get('/analytics', asyncHandler(async (req, res) => {
  const { from, to } = z.object({ from: dayParam, to: dayParam }).parse(req.query);
  const [allReports, users] = await Promise.all([store.listReports(), accounts.list()]);

  const names = new Map(users.map((u) => [u.id, u.name]));
  const nameOf = (id) => (id ? names.get(id) || id : '');
  const testerOf = (r) => r.AssignedAgent || r.CreatedBy;
  const brief = (r) => ({
    id: r.ReportID,
    awb: r.AWB,
    customer: r.CustomerName,
    productName: r.ProductName,
    productType: r.ProductType,
    status: r.HandlingStatus,
    issueFound: r.IssueFound,
    category: r.IssueCategory,
    description: r.IssueDescription,
    createdAt: r.CreatedAt,
    tester: nameOf(testerOf(r)),
  });
  const newestFirst = (a, b) => b.CreatedAt.localeCompare(a.CreatedAt);

  const reports = allReports.filter((r) => inRange(r.CreatedAt, from, to)).sort(newestFirst);
  const prev = previousPeriod(from, to);
  const prevReports = prev ? allReports.filter((r) => inRange(r.CreatedAt, prev.from, prev.to)) : [];
  const withIssue = (rows) => rows.filter((r) => r.IssueFound === 'Yes' && r.IssueCategory);

  // ---------- Issues: every known category (even at 0), plus any older/unknown ones in the data.
  const catKey = (type, cat) => `${type}|${cat}`;
  const categories = new Map();
  for (const [type, list] of Object.entries(ISSUE_CATEGORIES)) {
    for (const cat of list) categories.set(catKey(type, cat), { productType: type, category: cat, count: 0, prevCount: 0, isNew: NEW_ISSUE_CATEGORIES.includes(cat), known: true, reports: [] });
  }
  const ensureCat = (r) => {
    const key = catKey(r.ProductType, r.IssueCategory);
    if (!categories.has(key)) categories.set(key, { productType: r.ProductType, category: r.IssueCategory, count: 0, prevCount: 0, isNew: false, known: false, reports: [] });
    return categories.get(key);
  };
  for (const r of withIssue(reports)) {
    const c = ensureCat(r);
    c.count += 1;
    c.reports.push(brief(r));
  }
  for (const r of withIssue(prevReports)) ensureCat(r).prevCount += 1;
  const categoryList = [...categories.values()]
    .filter((c) => c.known || c.count || c.prevCount)
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

  const newIssues = withIssue(reports).filter((r) => NEW_ISSUE_CATEGORIES.includes(r.IssueCategory)).map(brief);

  // ---------- Products: grouped by product model (the CRM product name).
  const products = new Map();
  for (const r of reports) {
    const model = (r.ProductName || '(no product name)').trim();
    const key = `${r.ProductType}|${model.toLowerCase()}`;
    if (!products.has(key)) {
      products.set(key, { productName: model, productType: r.ProductType, tested: 0, issues: 0, attended: 0, unattended: 0, warehouse: 0, issueCounts: {}, testers: new Set(), reports: [] });
    }
    const p = products.get(key);
    p.tested += 1;
    if (r.HandlingStatus === 'Attended') p.attended += 1;
    else if (r.HandlingStatus === 'Sent to Warehouse') p.warehouse += 1;
    else p.unattended += 1;
    if (r.IssueFound === 'Yes') {
      p.issues += 1;
      if (r.IssueCategory) p.issueCounts[r.IssueCategory] = (p.issueCounts[r.IssueCategory] || 0) + 1;
    }
    const tester = nameOf(testerOf(r));
    if (tester) p.testers.add(tester);
    p.reports.push(brief(r));
  }
  const productList = [...products.values()]
    .map(({ issueCounts, testers, ...p }) => {
      const top = Object.entries(issueCounts).sort((a, b) => b[1] - a[1])[0];
      return {
        ...p,
        issueRate: p.tested ? Math.round((p.issues / p.tested) * 100) : 0,
        topIssue: top ? { category: top[0], count: top[1] } : null,
        testers: [...testers].sort(),
      };
    })
    .sort((a, b) => b.tested - a.tested || b.issues - a.issues || a.productName.localeCompare(b.productName));

  // ---------- Overview
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const byProduct = Object.fromEntries(Object.keys(PRODUCT_TYPES).map((k) => [k, 0]));
  let issuesFound = 0;
  let noIssue = 0;
  let pendingDocs = 0;
  let unassigned = 0;
  for (const r of reports) {
    if (byStatus[r.HandlingStatus] !== undefined) byStatus[r.HandlingStatus] += 1;
    if (byProduct[r.ProductType] !== undefined) byProduct[r.ProductType] += 1;
    if (r.IssueFound === 'Yes') issuesFound += 1;
    else if (r.IssueFound === 'No') noIssue += 1;
    if (missingSteps(r).length) pendingDocs += 1;
    if (!r.AssignedAgent) unassigned += 1;
  }

  // "Testing right now": open (Unattended) reports per tester — current state, not limited to the period.
  const testing = new Map();
  for (const r of allReports) {
    if (r.HandlingStatus !== 'Unattended') continue;
    const id = testerOf(r) || '';
    if (!testing.has(id)) testing.set(id, { tester: id ? nameOf(id) : 'Not assigned', open: 0, oldest: r.CreatedAt, reports: [] });
    const t = testing.get(id);
    t.open += 1;
    if (r.CreatedAt < t.oldest) t.oldest = r.CreatedAt;
    t.reports.push(brief(r));
  }
  const testingNow = [...testing.values()]
    .map((t) => ({ ...t, reports: t.reports.sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }))
    .sort((a, b) => b.open - a.open);

  res.json({
    from: from || null,
    to: to || null,
    previous: prev,
    today: todayKey(),
    overview: {
      total: reports.length,
      today: reports.filter((r) => dayKey(r.CreatedAt) === todayKey()).length,
      byStatus,
      byProduct,
      issuesFound,
      noIssue,
      issueNotRecorded: reports.length - issuesFound - noIssue,
      pendingDocs,
      unassigned,
      newIssues: newIssues.length,
      topIssues: categoryList.filter((c) => c.count > 0).slice(0, 5).map(({ reports: _r, ...c }) => c),
      testingNow,
      recent: reports.slice(0, 8).map(brief),
    },
    issues: { categories: categoryList, newIssues },
    products: productList,
  });
}));

export default router;
