import { useEffect, useState } from 'react';
import { SIZES, PREVIEW_SCALE, buildLabelHtml } from '../utils/labels.js';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/format.js';

// Step 9: 50×50 mm and 50×30 mm labels with a QR code of the AWB, plus AWB, customer and
// product. Printed through the browser print window at the exact label size (USB thermal
// printer on a PC). Every Print click is recorded with the agent and time.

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
  const [size, setSize] = useState(Object.keys(SIZES)[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all(Object.keys(SIZES).map(async (s) => [s, await buildLabelHtml(report, s)]))
      .then((entries) => alive && setPreviews(Object.fromEntries(entries)))
      .catch((e) => alive && setError(`Could not build the label: ${e.message}`));
    return () => { alive = false; };
  }, [report.AWB, report.CustomerName, report.ProductName]); // eslint-disable-line react-hooks/exhaustive-deps

  const { w, h, title } = SIZES[size];

  const print = async () => {
    setBusy(true);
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
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>Labels</h2>
      <div className="label-controls">
        <label>
          Label size
          <select value={size} disabled={busy} onChange={(e) => { setSize(e.target.value); setMessage(''); setError(''); }}>
            {Object.entries(SIZES).map(([s, { title: t }]) => <option key={s} value={s}>{t}</option>)}
          </select>
        </label>
        <button className="btn primary" disabled={!previews[size] || busy} onClick={print}>
          {busy ? 'Opening…' : 'Print label'}
        </button>
      </div>
      <div className="label-previews">
        {/* The frame is the real label size, enlarged on screen; the box around it reserves the enlarged size. */}
        <div className="label-frame" style={{ width: `${w * PREVIEW_SCALE}mm`, height: `${h * PREVIEW_SCALE}mm` }}>
          <iframe
            title={`Label ${title}`}
            srcDoc={previews[size] || ''}
            style={{ width: `${w}mm`, height: `${h}mm`, transform: `scale(${PREVIEW_SCALE})` }}
            tabIndex={-1}
          />
        </div>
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
