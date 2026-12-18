import { Router } from 'express';
import { z } from 'zod';
import { store } from '../services/store/index.js';
import { listPeople } from '../services/accounts/index.js';
import { AWB_PATTERN, ISSUE_CATEGORIES, WAREHOUSE_STATUS } from '../config/constants.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { nowStamp } from '../utils/dates.js';
import { config } from '../config/env.js';
import { createVideoRoutes } from './videos.js';
import { computeAgreement, latestSends, agentOf, rangeTest } from '../services/agreement.js';

// Warehouse section (warehouse staff and admins; mounted behind requireRole).
// Agents send a product with status "Sent to Warehouse"; the warehouse sees everything the
// agent recorded and decides whether the agent's issue is valid, can name the actual issue
// (a category or a custom description) and can record its own video.

const router = Router();

async function warehouseReport(id) {
  const report = await store.getReport(id);
  if (!report) throw new HttpError(404, 'Report not found');
  if (report.HandlingStatus !== WAREHOUSE_STATUS) throw new HttpError(400, 'This report has not been sent to the warehouse');
  return report;
}

// When the report was sent: the latest change to "Sent to Warehouse".
function sentAtOf(report, history) {
  const sent = history.filter((h) => h.ReportID === report.ReportID && h.ToStatus === WAREHOUSE_STATUS);
  return sent.map((h) => h.ChangedAt).sort().at(-1) || report.CompletedAt || report.UpdatedAt || report.CreatedAt;
}

// GET /api/warehouse/queue -> every report currently Sent to Warehouse, with its check (if any).
router.get('/queue', asyncHandler(async (req, res) => {
  const [reports, checks, users, history] = await Promise.all([
    store.listReports(), store.listWarehouseChecks(), listPeople(), store.listStatusHistory(),
  ]);
  const names = new Map(users.map((u) => [u.id, u.name]));
  const byReport = new Map(checks.map((c) => [c.ReportID, c]));
  const items = reports
    .filter((r) => r.HandlingStatus === WAREHOUSE_STATUS)
    .map((r) => {
      const check = byReport.get(r.ReportID) || null;
      const agent = r.AssignedAgent || r.CreatedBy;
      return {
        id: r.ReportID,
        awb: r.AWB,
        customer: r.CustomerName,
        productName: r.ProductName,
        productType: r.ProductType,
        issueFound: r.IssueFound,
        category: r.IssueCategory,
        description: r.IssueDescription,
        videoURL: r.VideoURL,
        agent: names.get(agent) || agent,
        sentAt: sentAtOf(r, history),
        checked: !!check?.IssueValid,
        issueValid: check?.IssueValid || '',
        actualCategory: check?.ActualCategory || '',
        customIssue: check?.CustomIssue || '',
        warehouseVideoURL: check?.VideoURL || '',
        checkedBy: check?.CheckedBy ? names.get(check.CheckedBy) || check.CheckedBy : '',
        checkedAt: check?.CheckedAt || '',
      };
    })
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  res.json(items);
}));

// GET /api/warehouse/agreement?from=YYYY-MM-DD&to=YYYY-MM-DD -> how often the warehouse agreed
// with each agent's issue report (warehouse staff and admins only, like the whole router).
const dayParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
router.get('/agreement', asyncHandler(async (req, res) => {
  const { from, to } = z.object({ from: dayParam, to: dayParam }).parse(req.query);
  const [reports, checks, users, history] = await Promise.all([
    store.listReports(), store.listWarehouseChecks(), listPeople(), store.listStatusHistory(),
  ]);
  const names = new Map(users.map((u) => [u.id, u.name]));
  const agentIds = new Set(users.filter((u) => u.role === 'agent').map((u) => u.id));
  // A warehouse login sees only the checks it did itself; admins see everyone's.
  const checkedBy = req.user.role === 'warehouse' ? req.user.id : undefined;
  const { overall, byAgent } = computeAgreement({ reports, checks, history, isAgent: (id) => agentIds.has(id), from, to, checkedBy });
  const agents = [...byAgent]
    .map(([id, s]) => ({ id, name: names.get(id) || id, ...s }))
    .sort((a, b) => b.checked - a.checked || a.name.localeCompare(b.name));
  res.json({ from: from || null, to: to || null, overall, agents });
}));

// GET /api/warehouse/wrong?from&to&changed=1 -> products where the warehouse said the agent's
// issue report was wrong (verdict "No"). changed=1 also includes "Yes, but a different actual
// issue". Counted by the day the warehouse checked them; the agent is the one who sent it.
router.get('/wrong', asyncHandler(async (req, res) => {
  const { from, to, changed } = z.object({ from: dayParam, to: dayParam, changed: z.enum(['1']).optional() }).parse(req.query);
  const [reports, checks, users, history, corrections] = await Promise.all([
    store.listReports(), store.listWarehouseChecks(), listPeople(), store.listStatusHistory(), listCheckHistory(),
  ]);
  const names = new Map(users.map((u) => [u.id, u.name]));
  const agentIds = new Set(users.filter((u) => u.role === 'agent').map((u) => u.id));
  const isAgent = (id) => agentIds.has(id);
  const reportOf = new Map(reports.map((r) => [r.ReportID, r]));
  const sentOf = latestSends(history);
  const edited = new Set(corrections.filter((h) => h.FromValid).map((h) => h.ReportID)); // not first-check rows
  const inRange = rangeTest(from, to);

  const items = [];
  for (const c of checks) {
    const r = reportOf.get(c.ReportID);
    if (!r || !inRange(c.CheckedAt)) continue;
    // A warehouse login sees only the checks it did itself; admins see everyone's.
    if (req.user.role === 'warehouse' && c.CheckedBy !== req.user.id) continue;
    const wrong = c.IssueValid === 'No';
    const categoryChanged = c.IssueValid === 'Yes' && !!c.ActualCategory && c.ActualCategory !== r.IssueCategory;
    if (!wrong && !(changed && categoryChanged)) continue;
    const agent = agentOf(r, sentOf.get(r.ReportID), isAgent);
    items.push({
      id: r.ReportID,
      awb: r.AWB,
      customer: r.CustomerName,
      productName: r.ProductName,
      productType: r.ProductType,
      agentId: agent,
      agent: names.get(agent) || agent,
      kind: wrong ? 'wrong' : 'category',
      agentSaid: { issueFound: r.IssueFound, category: r.IssueCategory, description: r.IssueDescription, videoURL: r.VideoURL },
      found: { actualCategory: c.ActualCategory, customIssue: c.CustomIssue, remarks: c.Remarks, videoURL: c.VideoURL },
      checkedBy: names.get(c.CheckedBy) || c.CheckedBy,
      checkedAt: c.CheckedAt,
      edited: edited.has(r.ReportID),
    });
  }
  items.sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
  const agents = [...new Map(items.map((i) => [i.agentId, i.agent]))].map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json({ from: from || null, to: to || null, items, agents });
}));

// GET /api/warehouse/awb/:awb -> the reports for a scanned AWB, so the warehouse can open
// the right one (or learn it hasn't been sent to the warehouse yet).
router.get('/awb/:awb', asyncHandler(async (req, res) => {
  const awb = String(req.params.awb).trim().toUpperCase();
  if (!AWB_PATTERN.test(awb)) throw new HttpError(400, 'Invalid AWB number: use 6–25 letters or digits');
  const reports = await store.findReportsByAwb(awb);
  res.json({
    awb,
    reports: reports
      .map((r) => ({ id: r.ReportID, status: r.HandlingStatus, productType: r.ProductType, productName: r.ProductName, customer: r.CustomerName, createdAt: r.CreatedAt }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  });
}));

// PUT /api/warehouse/:id/check { issueValid, actualCategory?, customIssue?, remarks? }
const checkSchema = z
  .object({
    issueValid: z.enum(['Yes', 'No'], { errorMap: () => ({ message: 'Choose Yes or No' }) }),
    actualCategory: z.string().trim().max(100).optional().default(''),
    customIssue: z.string().trim().max(1000).optional().default(''),
    remarks: z.string().trim().max(2000).optional().default(''),
    reason: z.string().trim().max(300).optional().default(''), // why a saved verdict is being changed
  })
  .superRefine((v, ctx) => {
    // If the agent's issue is wrong, the warehouse must say what it actually found.
    if (v.issueValid === 'No' && !v.actualCategory && !v.customIssue && v.remarks.length < 5) {
      ctx.addIssue({ code: 'custom', path: ['remarks'], message: 'Say what you found: pick the actual issue, describe a custom issue, or add remarks' });
    }
  });

// The correction history tab may not exist yet (npm run sheet:init creates it).
const listCheckHistory = (reportId) => store.listCheckHistory(reportId).catch((err) => {
  console.error('Reading CheckHistoryWarehouse failed:', err.message);
  return [];
});

router.put('/:id/check', asyncHandler(async (req, res) => {
  const input = checkSchema.parse(req.body);
  const report = await store.getReport(req.params.id);
  if (!report) throw new HttpError(404, 'Report not found');
  const current = await store.getWarehouseCheck(report.ReportID);
  // A first check needs the product at the warehouse. A saved verdict can always be corrected,
  // even after the product has moved on.
  if (!current?.IssueValid && report.HandlingStatus !== WAREHOUSE_STATUS) {
    throw new HttpError(400, 'This report has not been sent to the warehouse');
  }
  const allowed = ISSUE_CATEGORIES[report.ProductType] || [];
  if (input.actualCategory && !allowed.includes(input.actualCategory)) throw new HttpError(400, 'Unknown issue category for this product');

  // Flipping a saved verdict (Yes <-> No) needs a short reason, so the change is explained.
  const flipped = !!current?.IssueValid && current.IssueValid !== input.issueValid;
  if (flipped && input.reason.length < 3) {
    throw new HttpError(400, 'Say why you are changing the verdict');
  }

  const now = nowStamp();
  const saved = await store.saveWarehouseCheck(report.ReportID, {
    AWB: report.AWB,
    IssueValid: input.issueValid,
    ActualCategory: input.actualCategory,
    CustomIssue: input.customIssue,
    Remarks: input.remarks,
    CheckedBy: req.user.id,
    CheckedAt: now,
    UpdatedAt: now,
  });

  // The first verdict is recorded too (FromValid empty): later corrections overwrite CheckedBy /
  // CheckedAt, and the daily target counts who did the first check and when.
  if (!current?.IssueValid) {
    await store.addCheckHistory({
      ReportID: report.ReportID, AWB: report.AWB,
      FromValid: '', ToValid: input.issueValid, FromCategory: '', ToCategory: input.actualCategory,
      Reason: '', ChangedBy: req.user.id, ChangedAt: now,
    }).catch((err) => console.error(`Could not record the first check (report ${report.ReportID}). Run npm run sheet:init to create the CheckHistoryWarehouse tab. ${err.message}`));
  }

  // Record a correction: the verdict or the actual issue changed on a saved check.
  const recategorized = !!current?.IssueValid && (current.ActualCategory || '') !== input.actualCategory;
  if (flipped || recategorized) {
    await store.addCheckHistory({
      ReportID: report.ReportID, AWB: report.AWB,
      FromValid: current.IssueValid, ToValid: input.issueValid,
      FromCategory: current.ActualCategory || '', ToCategory: input.actualCategory,
      Reason: input.reason, ChangedBy: req.user.id, ChangedAt: now,
    }).catch((err) => console.error(`Could not record the check correction (report ${report.ReportID}). Run npm run sheet:init to create the CheckHistoryWarehouse tab. ${err.message}`));
  }
  res.json(saved);
}));

// GET /api/warehouse/:id/check-history -> the corrections of this report's verdict, oldest first.
router.get('/:id/check-history', asyncHandler(async (req, res) => {
  const [rows, users] = await Promise.all([listCheckHistory(req.params.id), listPeople()]);
  const names = new Map(users.map((u) => [u.id, u.name]));
  res.json(rows
    .filter((h) => h.FromValid) // corrections only, not the first-check row
    .map((h) => ({ ...h, ChangedByName: names.get(h.ChangedBy) || h.ChangedBy }))
    .sort((a, b) => a.ChangedAt.localeCompare(b.ChangedAt)));
}));

// Warehouse check video: POST /api/warehouse/:id/video (+ /blob-token, /from-blob on Vercel).
router.use(createVideoRoutes({
  blobFolder: 'warehouse-videos',
  fileSuffix: '_Warehouse',
  crmField: 'warehouse',
  // Saved in the warehouse folder (Webapp_warehouse_issue_video), not the agents' folder.
  workdriveFolder: () => config.zoho.workdriveWarehouseFolderId,
  async load(req) {
    const report = await warehouseReport(req.params.id);
    const check = await store.getWarehouseCheck(report.ReportID);
    return { report, current: { url: check?.VideoURL, fileId: check?.VideoFileID } };
  },
  persist: (report, v) => store.saveWarehouseCheck(report.ReportID, {
    AWB: report.AWB,
    VideoURL: v.url,
    VideoFileID: v.fileId,
    VideoUploadedAt: v.uploadedAt,
    UpdatedAt: v.uploadedAt,
  }),
}));

export default router;
