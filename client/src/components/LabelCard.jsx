import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/format.js';

// Step 9: 50×50 mm and 50×30 mm labels with a QR code of the AWB, plus AWB, customer and
// product. Printed through the browser print window at the exact label size (USB thermal
// printer on a PC). Every Print click is recorded with the agent and time.

const SIZES = {
  '50x50': { w: 50, h: 50, title: '50 × 50 mm' },
  '50x30': { w: 50, h: 30, title: '50 × 30 mm' },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function buildLabelHtml(report, size) {
  const { w, h } = SIZES[size];
  const qr = await QRCode.toString(String(report.AWB), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  const text = `
    <div class="awb">${esc(report.AWB)}</div>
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
    .text { min-width: 0; }
    .awb { font-weight: 700; word-break: break-all; line-height: 1.1; }
    .line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2; }
    .tall { flex-direction: column; align-items: center; justify-content: space-between; }
    .tall .qr { width: 29mm; height: 29mm; }
    .tall .text { width: 100%; text-align: center; }
    .tall .awb { font-size: 10pt; margin-top: 1mm; }
    .tall .line { font-size: 8.5pt; }
    .wide { flex-direction: row; align-items: center; gap: 2mm; }
    .wide .qr { width: 25mm; height: 25mm; flex: 0 0 25mm; }
    .wide .text { flex: 1; }
    .wide .awb { font-size: 8.5pt; margin-bottom: 1mm; }
    .wide .line { font-size: 7.5pt; }
  </style></head><body>${body}</body></html>`;
}

// Prints the label from a hidden frame so only the label (not the app page) is printed.
function printHtml(html) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  frame.contentWindow.onafterprint = cleanup;
  // Give the QR SVG a moment to lay out before opening the print window.
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(cleanup, 60_000); // fallback if onafterprint never fires
  }, 150);
}

export default function LabelCard({ report, labelPrints, onPrinted }) {
  const { agentName } = useAuth();
  const [previews, setPreviews] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all(Object.keys(SIZES).map(async (s) => [s, await buildLabelHtml(report, s)]))
      .then((entries) => alive && setPreviews(Object.fromEntries(entries)))
      .catch((e) => alive && setError(`Could not build the label: ${e.message}`));
    return () => { alive = false; };
  }, [report.AWB, report.CustomerName, report.ProductName]); // eslint-disable-line react-hooks/exhaustive-deps

  const print = async (size) => {
    setBusy(size);
    setError('');
    setMessage('');
    try {
      await api.recordLabelPrint(report.ReportID, size);
      setMessage(`${SIZES[size].title} label sent to the printer and recorded.`);
      onPrinted();
    } catch (err) {
      setError(`Label will print, but it could not be recorded: ${err.message}`);
    } finally {
      printHtml(previews[size] || (await buildLabelHtml(report, size)));
      setBusy('');
    }
  };

  return (
    <section className="card">
      <h2>Labels</h2>
      <div className="label-previews">
        {Object.entries(SIZES).map(([size, { w, h, title }]) => (
          <div key={size} className="label-preview">
            <iframe title={`Label ${title}`} srcDoc={previews[size] || ''} style={{ width: `${w}mm`, height: `${h}mm` }} tabIndex={-1} />
            <button className="btn primary small" disabled={!previews[size] || !!busy} onClick={() => print(size)}>
              {busy === size ? 'Opening…' : `Print ${title}`}
            </button>
          </div>
        ))}
      </div>
      <p className="muted small">
        In the print window choose your label printer, set margins to <strong>None</strong> and scale to <strong>100%</strong>.
      </p>
      {message && <div className="alert success">{message}</div>}
      {error && <div className="alert error">{error}</div>}

      <h3>Printing history ({labelPrints.length})</h3>
      {labelPrints.length === 0 ? (
        <p className="muted small">No labels printed yet.</p>
      ) : (
        <ol className="timeline">
          {labelPrints.map((p, i) => (
            <li key={i}>
              <strong>{SIZES[p.LabelSize]?.title || p.LabelSize}</strong>
              <span className="muted small"> · {formatDateTime(p.PrintedAt)} · {agentName(p.PrintedBy)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
