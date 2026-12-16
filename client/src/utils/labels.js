import QRCode from 'qrcode';
import { labelQrText } from './scan.js';

// Builds the printable HTML for a 50×50 or 50×30 mm label (QR of the AWB + AWB, customer, product).

export const SIZES = {
  '50x50': { w: 50, h: 50, title: '50 × 50 mm' },
  '50x30': { w: 50, h: 30, title: '50 × 30 mm' },
};

// How much bigger the on-screen preview is than the real label.
export const PREVIEW_SCALE = 1.5;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function buildLabelHtml(report, size) {
  const { w, h } = SIZES[size];
  const qr = await QRCode.toString(labelQrText(report.AWB), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  const text = `
    <div class="awb fit">${esc(report.AWB)}</div>
    <div class="line">${esc(report.CustomerName)}</div>
    <div class="line">${esc(report.ProductName)}</div>`;
  const body = size === '50x50'
    ? `<div class="label tall"><div class="qr">${qr}</div><div class="text">${text}</div></div>`
    : `<div class="label wide"><div class="qr">${qr}</div><div class="text">${text}</div></div>`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Label ${esc(report.AWB)} ${size}</title><style>
    @page { size: ${w}mm ${h}mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: ${w}mm; height: ${h}mm; overflow: hidden; background: #fff; }
    body { font-family: Arial, Helvetica, sans-serif; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .label { width: ${w}mm; height: ${h}mm; padding: 2mm; display: flex; overflow: hidden; }
    .qr svg { width: 100%; height: 100%; display: block; }
    .text { min-width: 0; overflow: hidden; }
    /* AWB always on one line; the script below shrinks it until it fits the width. */
    .awb { display: block; width: 100%; font-weight: 700; white-space: nowrap; overflow: hidden; line-height: 1.15; }
    .line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2; }
    .tall { flex-direction: column; align-items: center; justify-content: space-between; }
    .tall .qr { width: 29mm; height: 29mm; }
    .tall .text { width: 100%; text-align: center; }
    .tall .awb { font-size: 11pt; margin-top: 1mm; }
    .tall .line { font-size: 8.5pt; }
    .wide { flex-direction: row; align-items: center; gap: 1.5mm; }
    .wide .qr { width: 22mm; height: 22mm; flex: 0 0 22mm; }
    .wide .text { flex: 1; }
    .wide .awb { font-size: 9pt; margin-bottom: 1mm; }
    .wide .line { font-size: 7.5pt; }
  </style></head><body>${body}
  <script>
    document.querySelectorAll('.fit').forEach(function (el) {
      var size = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth && size > 5) { size -= 0.25; el.style.fontSize = size + 'px'; }
    });
  </script></body></html>`;
}

