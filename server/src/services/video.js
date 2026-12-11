import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import { SERVER_ROOT } from '../config/env.js';

export const MAX_SECONDS = 90;
const TMP_DIR = path.join(SERVER_ROOT, 'tmp');

// File name rule from the requirements: AWB_CustomerName_ProductName.mp4
// Spaces become "-", characters Windows/WorkDrive reject are removed.
export function videoFileName({ AWB, CustomerName, ProductName }) {
  const clean = (s) => String(s || '').trim().replace(/[\\/:*?"<>|#%{}~&]/g, '').replace(/\s+/g, '-').slice(0, 60) || 'NA';
  return `${clean(AWB)}_${clean(CustomerName)}_${clean(ProductName)}.mp4`;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args, { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg failed (${code}): ${stderr.split('\n').slice(-5).join(' ')}`))));
  });
}

// Converts any browser recording (WebM or MP4) to a widely playable MP4
// (H.264 video + AAC audio), capped at 90 seconds. Returns the MP4 bytes.
export async function toMp4(inputBuffer) {
  await fs.mkdir(TMP_DIR, { recursive: true });
  const id = crypto.randomUUID();
  const inFile = path.join(TMP_DIR, `${id}.in`);
  const outFile = path.join(TMP_DIR, `${id}.mp4`);
  try {
    await fs.writeFile(inFile, inputBuffer);
    await runFfmpeg([
      '-y', '-i', inFile,
      '-t', String(MAX_SECONDS),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p',
      '-vf', "scale='min(1280,iw)':-2",
      '-c:a', 'aac', '-b:a', '96k',
      '-movflags', '+faststart',
      outFile,
    ]);
    return await fs.readFile(outFile);
  } finally {
    await fs.rm(inFile, { force: true });
    await fs.rm(outFile, { force: true });
  }
}
