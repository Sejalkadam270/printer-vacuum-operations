import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import VideoCard from '../components/VideoCard.jsx';
import { VerdictBadge } from './Warehouse.jsx';
import { formatDateTime, PRODUCT_LABELS } from '../utils/format.js';
import { missingSteps } from '../utils/progress.js';

// One product at the warehouse: everything the agent recorded, then the warehouse's
// verdict (is the agent's issue valid?), the actual / custom issue, remarks and a video.

function CheckForm({ report, check, categories, onSaved, video }) {
  const [issueValid, setIssueValid] = useState(check?.IssueValid || '');
  const [actualCategory, setActualCategory] = useState(check?.ActualCategory || '');
  const [customIssue, setCustomIssue] = useState(check?.CustomIssue || '');
  const [remarks, setRemarks] = useState(check?.Remarks || '');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // Open while the check still has to be done; closed once it has been saved.
  const [open, setOpen] = useState(!check?.IssueValid);

  const save = async (e) => {
    e.preventDefault();
    const local = {};
    if (!issueValid) local.issueValid = 'Choose Yes or No';
    if (issueValid === 'No' && !actualCategory && !customIssue.trim() && remarks.trim().length < 5) {
      local.remarks = 'Say what you found: pick the actual issue, describe a custom issue, or add remarks';
    }
    setErrors(local);
    setMessage('');
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      const saved = await api.saveWarehouseCheck(report.ReportID, { issueValid, actualCategory, customIssue, remarks });
      setMessage('Warehouse check saved.');
      onSaved(saved);
    } catch (err) {
      setErrors(err.body?.fields || {});
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      {/* The header is the dropdown: click it to open or close the check and the video. */}
      <button type="button" className="pune-head" aria-expanded={open} aria-controls="wh-check-body" onClick={() => setOpen((v) => !v)}>
        <h2>Warehouse check</h2>
        <svg className={`pune-chevron${open ? ' open' : ''}`} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id="wh-check-body" className="collapse-body wh-check-body" hidden={!open}>
      <form onSubmit={save}>
      <fieldset className="radio-row">
        <legend>Is the agent's issue valid? *</legend>
        {[['Yes', 'Yes, issue is correct'], ['No', 'No, issue is not correct']].map(([v, label]) => (
          <label key={v} className="check">
            <input type="radio" name="issueValid" value={v} checked={issueValid === v} onChange={() => setIssueValid(v)} /> {label}
          </label>
        ))}
        {errors.issueValid && <span className="field-error">{errors.issueValid}</span>}
      </fieldset>

      <label>
        Actual issue {issueValid === 'No' ? '(what you found)' : '(if different or additional)'}
        <select value={actualCategory} onChange={(e) => setActualCategory(e.target.value)}>
          <option value="">— None —</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>

      <label>
        Custom issue (not in the list)
        <textarea rows={2} value={customIssue} onChange={(e) => setCustomIssue(e.target.value)} placeholder="Optional: describe any other problem you found" />
      </label>

      <label>
        Remarks
        <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional" />
        {errors.remarks && <span className="field-error">{errors.remarks}</span>}
      </label>

      {message && <div className={`alert ${Object.keys(errors).length ? 'error' : 'success'}`}>{message}</div>}
      <div className="actions">
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : check?.IssueValid ? 'Update check' : 'Save check'}</button>
      </div>
      </form>
      {video}
      </div>
    </section>
  );
}

export default function WarehouseCheck() {
  const { id } = useParams();
  const { user, appConfig, agentName } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showPune, setShowPune] = useState(false);

  useEffect(() => {
    api.getReport(id).then(setData).catch((e) => setError(e.message));
  }, [id]);

  if (!['warehouse', 'admin'].includes(user.role)) return <Navigate to="/" replace />;
  if (error && !data) return <div className="alert error">{error}</div>;
  if (!data) return <p className="muted">Loading…</p>;

  const { report, history } = data;
  const check = data.warehouseCheck;
  const setCheck = (c) => setData((d) => ({ ...d, warehouseCheck: c }));
  const atWarehouse = report.HandlingStatus === 'Sent to Warehouse';
  // The Pune office (agent) part is complete: status, issue report and video are all in.
  const puneDone = missingSteps(report).length === 0;
  const sent = history.filter((h) => h.ToStatus === 'Sent to Warehouse').at(-1);

  return (
    <>
      <p><Link to="/warehouse">← Back to warehouse</Link></p>
      <div className="page-head">
        <h1>AWB {report.AWB}</h1>
        <VerdictBadge issueValid={check?.IssueValid} />
      </div>

      {!atWarehouse && (
        <div className="alert warn">This product is no longer marked “Sent to Warehouse” (status: {report.HandlingStatus}), so it can't be checked here.</div>
      )}

      <div className="pune-wrap">
        <section className="card">
          {/* The whole header is the dropdown: click it to open or close the details. */}
          <button type="button" className="pune-head" aria-expanded={showPune} aria-controls="pune-info" onClick={() => setShowPune((v) => !v)}>
            <h2>Pune Office remark</h2>
            {puneDone && (
              <span className="tag-completed">
                Completed
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" /><path d="m8 12.5 2.7 2.7L16 9.5" />
                </svg>
              </span>
            )}
            <svg className={`pune-chevron${showPune ? ' open' : ''}`} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
          <div id="pune-info" hidden={!showPune}>
            <dl className="details">
              <dt>Product</dt><dd>{report.ProductName} <span className="muted small">({PRODUCT_LABELS[report.ProductType]})</span></dd>
              <dt>Customer</dt><dd>{report.CustomerName}</dd>
              <dt>Customer number</dt><dd>{report.CustomerPhone || '—'}</dd>
              <dt>Serial number</dt><dd>{report.SerialNumber || '—'}</dd>
              <dt>AWB</dt><dd>{report.AWB}</dd>
              <dt>Agent</dt><dd>{agentName(report.AssignedAgent || report.CreatedBy)}</dd>
              <dt>Sent to warehouse</dt><dd>{sent ? `${formatDateTime(sent.ChangedAt)} by ${agentName(sent.ChangedBy)}` : '—'}</dd>
            </dl>
            <h3 className="pune-sub">What the agent reported</h3>
            <dl className="details">
              <dt>Issue found</dt><dd>{report.IssueFound || '—'}</dd>
              {report.IssueFound === 'Yes' && (<><dt>Category</dt><dd><strong>{report.IssueCategory}</strong></dd></>)}
              <dt>Description</dt><dd className="pre-wrap">{report.IssueDescription || '—'}</dd>
              <dt>Agent's video</dt>
              <dd>
                {report.VideoURL
                  ? <><a href={report.VideoURL} target="_blank" rel="noreferrer">Watch in WorkDrive</a> <span className="muted small">· {formatDateTime(report.VideoUploadedAt)}</span></>
                  : '—'}
              </dd>
            </dl>
          </div>
        </section>
      </div>

      {check?.CheckedAt && (
        <p className="muted small">Last checked {formatDateTime(check.CheckedAt)} by {agentName(check.CheckedBy)}.</p>
      )}

      {atWarehouse && (
        <CheckForm
          key={report.ReportID}
          report={report}
          check={check}
          categories={appConfig?.issueCategories[report.ProductType] || []}
          onSaved={setCheck}
          video={
            <VideoCard
              embedded
              report={report}
              apiBase={`/api/warehouse/${encodeURIComponent(report.ReportID)}`}
              blobFolder="warehouse-videos"
              // '' (not undefined), otherwise VideoCard falls back to the agent's video.
              videoURL={check?.VideoURL || ''}
              videoUploadedAt={check?.VideoUploadedAt || ''}
              title="Warehouse video (up to 90 seconds)"
              onUploaded={setCheck}
            />
          }
        />
      )}
    </>
  );
}
