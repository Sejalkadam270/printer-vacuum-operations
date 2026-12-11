import { Router } from 'express';
import { AWB_PATTERN } from '../config/constants.js';
import { lookupAwb } from '../services/lookup.js';
import { store } from '../services/store/index.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';

const router = Router();

// GET /api/lookup/awb/:awb -> { awb, details|null, existingReports: [...] }
router.get('/awb/:awb', asyncHandler(async (req, res) => {
  const awb = String(req.params.awb).trim().toUpperCase();
  if (!AWB_PATTERN.test(awb)) throw new HttpError(400, 'Invalid AWB number: use 6–25 letters or digits');

  const [details, existing] = await Promise.all([
    lookupAwb(awb).catch((err) => {
      // A CRM outage must not block the agent: fall back to manual entry.
      console.error('AWB lookup failed:', err.message);
      return null;
    }),
    store.findReportsByAwb(awb),
  ]);

  res.json({
    awb,
    details,
    existingReports: existing.map((r) => ({ id: r.ReportID, productType: r.ProductType, status: r.HandlingStatus, createdAt: r.CreatedAt })),
  });
}));

export default router;
