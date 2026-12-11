import express, { Router } from 'express';
import { z } from 'zod';
import { handleUpload } from '@vercel/blob/client';
import { get as getBlob, del as deleteBlob } from '@vercel/blob';
import { store } from '../services/store/index.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { toMp4, videoFileName } from '../services/video.js';
import { uploadFile, createExternalLink } from '../services/zoho/workdrive.js';
import { nowStamp } from '../utils/dates.js';

const router = Router();
const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
const BLOB_ACCESS = process.env.BLOB_ACCESS || 'private';

// Step 8 — two ways to get the video to the server:
//  1. Direct  (local PC): browser POSTs the raw video to /:id/video.
//  2. Blob    (Vercel):   Vercel rejects requests over 4.5 MB, so the browser uploads the
//     video to Vercel Blob first (/:id/video/blob-token gives it permission), then calls
//     /:id/video/from-blob; the server downloads it, converts it, sends it to WorkDrive
//     and deletes the temporary Blob copy.

async function getEditableReport(req) {
  const report = await store.getReport(req.params.id);
  if (!report) throw new HttpError(404, 'Report not found');
  const allowed = req.user.role === 'admin' || [report.AssignedAgent, report.CreatedBy].includes(req.user.id);
  if (!allowed) throw new HttpError(403, 'Only the assigned agent or an admin can add the video');
  return report;
}

async function saveVideo(report, buffer, contentType) {
  const mp4 = await toMp4(buffer, contentType);
  const filename = videoFileName(report);
  const fileId = await uploadFile({ buffer: mp4, filename, contentType: 'video/mp4' });
  if (!fileId) throw new Error('WorkDrive upload returned no file id');

  // A retake with the same name overwrites the file (same id), so the old link still works.
  const url = fileId === report.VideoFileID && report.VideoURL
    ? report.VideoURL
    : await createExternalLink(fileId, filename);

  return store.updateReport(report.ReportID, {
    VideoURL: url || '',
    VideoFileID: fileId,
    VideoUploadedAt: nowStamp(),
    UpdatedAt: nowStamp(),
  });
}

// 1. Direct upload (raw video bytes in the body).
router.post(
  '/:id/video',
  express.raw({ type: ['video/*', 'application/octet-stream'], limit: '250mb' }),
  asyncHandler(async (req, res) => {
    const report = await getEditableReport(req);
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) throw new HttpError(400, 'No video received');
    res.json(await saveVideo(report, req.body, req.headers['content-type']));
  })
);

// 2a. Gives the browser a short-lived permission to upload this report's video to Vercel Blob.
router.post('/:id/video/blob-token', asyncHandler(async (req, res) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new HttpError(400, 'Vercel Blob is not set up');
  const report = await getEditableReport(req);
  const prefix = `videos/${report.ReportID}/`;
  const result = await handleUpload({
    request: req,
    body: req.body,
    onBeforeGenerateToken: async (pathname) => {
      if (!pathname.startsWith(prefix)) throw new HttpError(400, 'Invalid upload path');
      return {
        allowedContentTypes: ['video/*'],
        maximumSizeInBytes: MAX_VIDEO_BYTES,
        addRandomSuffix: true,
        validUntil: Date.now() + 15 * 60 * 1000,
      };
    },
  });
  res.json(result);
}));

// 2b. Takes the uploaded Blob, converts it and saves it to WorkDrive.
router.post('/:id/video/from-blob', asyncHandler(async (req, res) => {
  const { url, contentType } = z.object({ url: z.string().url(), contentType: z.string().optional().default('') }).parse(req.body);
  const report = await getEditableReport(req);

  const blob = await getBlob(url, { access: BLOB_ACCESS });
  if (!blob || blob.statusCode !== 200) throw new HttpError(400, 'Uploaded video not found');
  if (!blob.blob.pathname.startsWith(`videos/${report.ReportID}/`)) throw new HttpError(400, 'Video does not belong to this report');

  try {
    const buffer = Buffer.from(await new Response(blob.stream).arrayBuffer());
    res.json(await saveVideo(report, buffer, contentType));
  } finally {
    await deleteBlob(url).catch((err) => console.error('Could not delete temporary blob:', err.message));
  }
}));

export default router;
