import { lazy, Suspense, useCallback, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

// The barcode library is large, so it loads only when the camera is opened.
const CameraScanner = lazy(() => import('../components/CameraScanner.jsx'));
import StatusBadge from '../components/StatusBadge.jsx';
import { PRODUCT_LABELS, formatDateTime } from '../utils/format.js';
import { matchModel, sectionOf } from '../utils/products.js';

const EMPTY = { customerName: '', customerPhone: '', productName: '' };

export default function NewReport() {
  const { type } = useParams();
  const navigate = useNavigate();
  const { appConfig } = useAuth();

  const [awb, setAwb] = useState('');
  const [camera, setCamera] = useState(false);
  const [lookup, setLookup] = useState(null); // { awb, details, existingReports }
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [duplicateId, setDuplicateId] = useState('');

  const runLookup = useCallback(async (raw) => {
    const value = String(raw).trim().toUpperCase();
    setAwb(value);
    setError('');
    setFieldErrors({});
    setDuplicateId('');
    if (appConfig && !new RegExp(appConfig.awbPattern).test(value)) {
      setError('Invalid AWB number: use 6–25 letters or digits.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.lookupAwb(value);
      setLookup(res);
      const models = appConfig?.productModels?.[type] || [];
      // Product: the CRM product if it belongs to this section; without CRM data,
      // preselect it when the section has only one product.
      const productName = res.details
        ? matchModel(appConfig?.productModels, type, res.details.productName) || ''
        : models.length === 1 ? models[0] : '';
      setForm(res.details ? {
        customerName: res.details.customerName || '',
        customerPhone: res.details.customerPhone || '',
        productName,
      } : { ...EMPTY, productName });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [appConfig, type]);

  const onDetected = useCallback((text) => {
    setCamera(false);
    runLookup(text);
  }, [runLookup]);

  if (!PRODUCT_LABELS[type]) return <Navigate to="/products" replace />;

  const submit = async (e, allowDuplicate = false) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      const report = await api.createReport({
        productType: type,
        awb: lookup.awb,
        ...form,
        detailsSource: lookup.details ? 'crm' : 'manual',
        allowDuplicate,
      });
      navigate(`/reports/${report.ReportID}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setDuplicateId(err.body.existingReportId);
      setFieldErrors(err.body?.fields || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const openReports = lookup?.existingReports || [];

  // Each section only takes its own products (Printers: DEV Printer, Vacuum: CVC models).
  const models = appConfig?.productModels?.[type] || [];
  const crmProduct = lookup?.details?.productName || '';
  const wrongProduct = !!lookup?.details && !matchModel(appConfig?.productModels, type, crmProduct);
  const otherSection = wrongProduct ? sectionOf(appConfig?.productModels, crmProduct) : null;

  return (
    <>
      <h1>New report: {PRODUCT_LABELS[type]}</h1>

      <section className="card">
        <h2>1. Scan AWB</h2>
        <form className="awb-row" onSubmit={(e) => { e.preventDefault(); runLookup(awb); }}>
          <input
            className="awb-input"
            placeholder="Scan with USB scanner or type AWB, then press Enter"
            value={awb}
            onChange={(e) => { setAwb(e.target.value); setLookup(null); }}
            autoFocus
          />
          <button className="btn primary" disabled={busy || !awb.trim()}>Find</button>
          <button type="button" className="btn ghost" onClick={() => setCamera((c) => !c)}>
            {camera ? 'Close camera' : 'Use camera'}
          </button>
        </form>
        {camera && (
          <Suspense fallback={<p className="muted small">Starting camera…</p>}>
            <CameraScanner onDetected={onDetected} onClose={() => setCamera(false)} />
          </Suspense>
        )}
      </section>

      {error && (
        <div className={`alert ${duplicateId ? 'warn' : 'error'}`}>
          {duplicateId
            ? `Not saved yet: AWB ${lookup?.awb} already has an open report (${duplicateId}). Open that report, or save a second report for the same AWB.`
            : error}
          {duplicateId && (
            <div className="alert-actions">
              <Link className="btn ghost small" to={`/reports/${duplicateId}`}>Open existing report</Link>
              <button className="btn ghost small" onClick={() => submit(null, true)}>Save a second report</button>
            </div>
          )}
        </div>
      )}

      {lookup && wrongProduct && (
        <div className="alert error">
          {otherSection ? (
            <>
              AWB {lookup.awb} is for <strong>{crmProduct}</strong>, which is a <strong>{PRODUCT_LABELS[otherSection]}</strong> product.
              You can't create it under {PRODUCT_LABELS[type]}.
              <div className="alert-actions">
                <Link className="btn ghost small" to={`/products/${otherSection}/new`}>Go to {PRODUCT_LABELS[otherSection]}</Link>
              </div>
            </>
          ) : (
            <>
              AWB {lookup.awb} is for <strong>{crmProduct || 'an unknown product'}</strong>, which is not a {PRODUCT_LABELS[type]} product.
              You can't create it here. Under {PRODUCT_LABELS[type]} you can only report: {models.join(', ')}.
            </>
          )}
        </div>
      )}

      {lookup && !wrongProduct && (
        <form className="card" onSubmit={submit}>
          <h2>2. Customer &amp; product details</h2>
          {lookup.details ? (
            <div className="alert success">Details found in CRM for AWB {lookup.awb}. Check them before saving.</div>
          ) : (
            <div className="alert warn">No CRM record found for AWB {lookup.awb}. Enter the details manually.</div>
          )}
          {openReports.length > 0 && (
            <div className="alert warn">
              This AWB already has {openReports.length} report(s):
              <ul>
                {openReports.map((r) => (
                  <li key={r.id}>
                    <Link to={`/reports/${r.id}`}>{r.id}</Link> · {formatDateTime(r.createdAt)} · <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid-2">
            <label>AWB number<input value={lookup.awb} readOnly /></label>
            <label>Customer name *<input value={form.customerName} onChange={set('customerName')} />
              {fieldErrors.customerName && <span className="field-error">{fieldErrors.customerName}</span>}</label>
            <label>Customer number (DT Number)<input value={form.customerPhone} onChange={set('customerPhone')} inputMode="tel" />
              {fieldErrors.customerPhone && <span className="field-error">{fieldErrors.customerPhone}</span>}</label>
            <label>Product *
              <select value={form.productName} onChange={set('productName')}>
                <option value="">Select…</option>
                {models.map((m) => <option key={m}>{m}</option>)}
              </select>
              {fieldErrors.productName && <span className="field-error">{fieldErrors.productName}</span>}</label>
          </div>
          <div className="actions">
            <button className="btn primary" disabled={busy || !form.productName}>{busy ? 'Saving…' : 'Create report'}</button>
          </div>
        </form>
      )}
    </>
  );
}
