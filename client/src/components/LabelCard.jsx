import { useEffect, useState } from 'react';
import { SIZES, PREVIEW_SCALE, buildLabelHtml } from '../utils/labels.js';
import { api } from '../api/client.js';
import { labelQrText } from '../utils/scan.js';
import { webBluetoothSupported, connectPrinter, printViaBluetooth, connectedName } from '../utils/webBluetooth.js';
import { printHelper, HelperUnreachable } from '../utils/printHelper.js';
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

  // Label printer helper on this PC (optional). null = not running.
  const [helper, setHelper] = useState(null); // { printer, connected }
  const [devices, setDevices] = useState(null); // null = not scanning, [] = scanned
  const [scanning, setScanning] = useState(false);

  // Printing over the browser's Bluetooth (no helper needed).
  const [btName, setBtName] = useState(connectedName());
  const pickBluetooth = async () => {
    setScanning(true);
    setError('');
    try {
      setBtName(await connectPrinter({ forcePick: true }));
      setMessage('Label printer connected. Now click Print label.');
    } catch (err) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const refreshHelper =() => printHelper.status().then(setHelper).catch(() => setHelper(null));
  useEffect(() => { refreshHelper(); }, []);

  const scan = async () => {
    setScanning(true);
    setError('');
    try {
      setDevices((await printHelper.devices()).devices);
    } catch (err) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const prepare = async () => {
    setScanning(true);
    setError('');
    setMessage('');
    try {
      await printHelper.setup();
      setMessage('Printer prepared. It should feed a few labels while it measures the paper. Now click Print label.');
    } catch (err) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const choose = async (d) => {
    setError('');
    setScanning(true);
    try {
      await printHelper.connect(d.address, d.name);
      setDevices(null);
      await refreshHelper();
      setMessage(`Label printer set: ${d.name || d.address}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const print = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    let direct = false;
    // Straight to the label printer when the helper is running and a printer is chosen;
    // otherwise (or if the helper isn't running) use the browser print window.
    if (helper?.printer) {
      try {
        const r = await printHelper.print({ awb: report.AWB, customer: report.CustomerName, product: report.ProductName, qr: labelQrText(report.AWB), size });
        direct = true;
        if (r.confirmed === false) setMessage('Sent to the printer, but it did not confirm. Check the label.');
      } catch (err) {
        if (!(err instanceof HelperUnreachable)) {
          setError(err.message);
          setBusy(false);
          return;
        }
        setHelper(null);
      }
    }
    // No helper: print over the browser's own Bluetooth (Chrome / Edge, Android or computer).
    if (!direct && !helper?.printer && webBluetoothSupported()) {
      try {
        await printViaBluetooth({ awb: report.AWB, customer: report.CustomerName, product: report.ProductName, qr: labelQrText(report.AWB), size });
        direct = true;
        setBtName(connectedName());
      } catch (err) {
        setError(err.message);
        setBusy(false);
        return;
      }
    }
    try {
      await api.recordLabelPrint(report.ReportID, size);
      if (!direct || !message) setMessage(`${SIZES[size].title} label sent to the printer and recorded.`);
      onPrinted();
    } catch (err) {
      setError(`Label will print, but it could not be recorded: ${err.message}`);
    } finally {
      if (!direct) printHtml(previews[size] || (await buildLabelHtml(report, size)));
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
      {helper ? (
        <div className="small">
          <strong>Label printer:</strong> {helper.printer ? (helper.printer.name || helper.printer.address) : 'not chosen yet'}{' '}
          <button type="button" className="btn ghost small" disabled={scanning} onClick={scan}>
            {scanning ? 'Please wait…' : helper.printer ? 'Change printer' : 'Find printer'}
          </button>
          {helper.printer && (
            <button type="button" className="btn ghost small" disabled={scanning} onClick={prepare} title="Do this once, and again when you change the label paper">
              Prepare printer
            </button>
          )}
          {devices && (
            devices.length === 0
              ? <p className="muted small">No printer found. Switch it on, keep it close, and try again.</p>
              : <ul className="plain-list">
                  {devices.map((d) => (
                    <li key={d.address}>
                      <span>{d.name || '(no name)'} <span className="muted small">{d.address}</span></span>
                      <button type="button" className="btn primary small" disabled={scanning} onClick={() => choose(d)}>Use this</button>
                    </li>
                  ))}
                </ul>
          )}
        </div>
      ) : webBluetoothSupported() ? (
        <div className="small">
          <strong>Label printer:</strong> {btName || 'not connected yet'}{' '}
          <button type="button" className="btn ghost small" disabled={scanning || busy} onClick={pickBluetooth}>
            {scanning ? 'Please wait…' : btName ? 'Change printer' : 'Connect printer'}
          </button>
          <p className="muted small">Switch the printer on and keep it close. Printing goes straight over Bluetooth from this browser.</p>
        </div>
      ) : (
        <p className="muted small">
          In the print window choose your label printer, set margins to <strong>None</strong> and scale to <strong>100%</strong>.
          (To print straight to the Bluetooth label printer, start the print helper on this PC.)
        </p>
      )}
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
