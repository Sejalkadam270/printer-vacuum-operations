import { Router } from 'express';
import { PRODUCT_TYPES, PRODUCT_MODELS, STATUSES, ISSUE_CATEGORIES, AWB_PATTERN } from '../config/constants.js';
import { store } from '../services/store/index.js';
import { asyncHandler } from '../middleware/errors.js';

const router = Router();

router.get('/config', (req, res) => {
  res.json({
    productTypes: Object.values(PRODUCT_TYPES),
    statuses: STATUSES,
    issueCategories: ISSUE_CATEGORIES,
    productModels: PRODUCT_MODELS,
    awbPattern: AWB_PATTERN.source,
    // 'blob' on Vercel (uploads go through Vercel Blob), 'direct' on a normal server.
    videoUpload: process.env.BLOB_READ_WRITE_TOKEN ? 'blob' : 'direct',
    blobAccess: process.env.BLOB_ACCESS || 'private',
  });
});

// Agents list (for showing names next to IDs). No password hashes leave the server.
router.get('/agents', asyncHandler(async (req, res) => {
  const users = await store.listUsers();
  res.json(users.map((u) => ({ id: u.UserID, name: u.Name, role: u.Role, active: u.Active !== 'No' })));
}));

export default router;
