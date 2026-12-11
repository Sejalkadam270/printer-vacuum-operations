import { Router } from 'express';
import { store } from '../services/store/index.js';
import { PRODUCT_TYPES, STATUSES } from '../config/constants.js';
import { asyncHandler } from '../middleware/errors.js';
import { dayKey, todayKey } from '../utils/dates.js';

const router = Router();

function summarize(rows, today) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  let todayCount = 0;
  let issues = 0;
  for (const r of rows) {
    if (byStatus[r.HandlingStatus] !== undefined) byStatus[r.HandlingStatus] += 1;
    if (dayKey(r.CreatedAt) === today) todayCount += 1;
    if (r.IssueFound === 'Yes') issues += 1;
  }
  return { total: rows.length, today: todayCount, issuesFound: issues, byStatus };
}

// GET /api/dashboard/summary -> overall + per-product counts
router.get('/summary', asyncHandler(async (req, res) => {
  const rows = await store.listReports();
  const today = todayKey();
  const byProduct = {};
  for (const key of Object.keys(PRODUCT_TYPES)) {
    const productRows = rows.filter((r) => r.ProductType === key);
    const categories = {};
    for (const r of productRows) {
      if (r.IssueFound === 'Yes' && r.IssueCategory) categories[r.IssueCategory] = (categories[r.IssueCategory] || 0) + 1;
    }
    byProduct[key] = { ...summarize(productRows, today), categories };
  }
  res.json({ overall: summarize(rows, today), byProduct });
}));

export default router;
