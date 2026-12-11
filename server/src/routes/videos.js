import express, { Router } from 'express';
import { store } from '../services/store/index.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { toMp4, videoFileName } from '../services/video.js';
import { uploadFile, createExternalLink } from '../services/zoho/workdrive.js';
import { nowStamp } from '../utils/dates.js';

const router = Router();

// POST /api/reports/:id/video  (raw video bytes in the body) — Step 8
router.post(
  '/:id/video',
  express.raw({ type: ['video/*', 'application/octet-stream'], limit: '250mb' }),
  asyncHandler(async (req, res) => {
    const report = await store.getReport(req.params.id);
    if (!report) throw new HttpError(404, 'Report not found');
    const allowed = req.user.role === 'admin' || [report.AssignedAgent, report.CreatedBy].includes(req.user.id);
    if (!allowed) throw new HttpError(403, 'Only the assigned agent or an admin can add the video');
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) throw new HttpError(400, 'No video received');

    const mp4 = await toMp4(req.body);
    const filename = videoFileName(report);
    const fileId = await uploadFile({ buffer: mp4, filename, contentType: 'video/mp4' });
    if (!fileId) throw new Error('WorkDrive upload returned no file id');

    // A retake with the same name overwrites the file (same id), so the old link still works.
    const url = fileId === report.VideoFileID && report.VideoURL
      ? report.VideoURL
      : await createExternalLink(fileId, filename);

    const updated = await store.updateReport(report.ReportID, {
      VideoURL: url || '',
      VideoFileID: fileId,
      VideoUploadedAt: nowStamp(),
      UpdatedAt: nowStamp(),
    });
    res.json(updated);
  })
);

export default router;
