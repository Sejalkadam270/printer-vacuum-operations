import { Router } from 'express';
import { z } from 'zod';
import { store } from '../services/store/index.js';
import { listPeople } from '../services/accounts/index.js';
import { AWB_PATTERN, ISSUE_CATEGORIES, WAREHOUSE_STATUS } from '../config/constants.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { nowStamp } from '../utils/dates.js';
import { config } from '../config/env.js';
import { createVideoRoutes } from './videos.js';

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
  })
  .superRefine((v, ctx) => {
    // If the agent's issue is wrong, the warehouse must say what it actually found.
    if (v.issueValid === 'No' && !v.actualCategory && !v.customIssue && v.remarks.length < 5) {
      ctx.addIssue({ code: 'custom', path: ['remarks'], message: 'Say what you found: pick the actual issue, describe a custom issue, or add remarks' });
    }
  });

router.put('/:id/check', asyncHandler(async (req, res) => {
  const input = checkSchema.parse(req.body);
  const report = await warehouseReport(req.params.id);
  const allowed = ISSUE_CATEGORIES[report.ProductType] || [];
  if (input.actualCategory && !allowed.includes(input.actualCategory)) throw new HttpError(400, 'Unknown issue category for this product');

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
  res.json(saved);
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
