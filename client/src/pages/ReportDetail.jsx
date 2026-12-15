import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import ProductImage from '../components/ProductImage.jsx';
import AssignmentCard from '../components/AssignmentCard.jsx';
import VideoCard from '../components/VideoCard.jsx';
import LabelCard from '../components/LabelCard.jsx';
import { VerdictBadge } from './Warehouse.jsx';
import { formatDateTime, PRODUCT_LABELS } from '../utils/format.js';

import { missingSteps } from '../utils/progress.js';

const WAREHOUSE = 'Sent to Warehouse';

// Mirrors issueReportComplete() on the server.
function issueReportComplete(r) {
  if (r.IssueFound === 'No') return true;
  return r.IssueFound === 'Yes' && Boolean((r.IssueCategory || '').trim()) && (r.IssueDescription || '').trim().length >= 5;
}

function IssueForm({ report, categories, onSaved, onDirtyChange }) {
  const [issueFound, setIssueFound] = useState(report.IssueFound || '');
  const [category, setCategory] = useState(report.IssueCategory || '');
  const [description, setDescription] = useState(report.IssueDescription || '');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const dirty = issueFound !== (report.IssueFound || '')
    || (issueFound === 'Yes' && category !== (report.IssueCategory || ''))
    || description.trim() !== (report.IssueDescription || '').trim();
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  const save = async (e) => {
    e.preventDefault();
    const local = {};
    if (!issueFound) local.issueFound = 'Choose Yes or No';
    if (issueFound === 'Yes' && !category) local.issueCategory = 'Select an issue category';
    if (issueFound === 'Yes' && description.trim().length < 5) local.issueDescription = 'Describe the issue (at least 5 characters)';
    setErrors(local);
    setMessage('');
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      const updated = await api.saveIssue(report.ReportID, { issueFound, issueCategory: category, issueDescription: description });
      setMessage('Issue details saved.');
      onSaved(updated);
    } catch (err) {
      setErrors(err.body?.fields || {});
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="issue" className="card" onSubmit={save}>
      <h2>Issue report</h2>
      <fieldset className="radio-row">
        <legend>Issue found? *</legend>
        {['Yes', 'No'].map((v) => (
          <label key={v} className="check">
            <input type="radio" name="issueFound" value={v} checked={issueFound === v} onChange={() => setIssueFound(v)} /> {v}
          </label>
        ))}
        {errors.issueFound && <span className="field-error">{errors.issueFound}</span>}
      </fieldset>

      {issueFound === 'Yes' && (
        <label>
          Issue category *
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Select…</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          {errors.issueCategory && <span className="field-error">{errors.issueCategory}</span>}
        </label>
      )}

      <label>
        Description {issueFound === 'Yes' ? '*' : '(optional)'}
        <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
        {errors.issueDescription && <span className="field-error">{errors.issueDescription}</span>}
      </label>

      {message && <div className={`alert ${Object.keys(errors).length ? 'error' : 'success'}`}>{message}</div>}
      <div className="actions">
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save issue details'}</button>
      </div>
    </form>
  );
}

export default function ReportDetail() {
  const { id } = useParams();
  const { user, appConfig, agentName } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [issueDirty, setIssueDirty] = useState(false);
  const { hash } = useLocation();

  const load =() => api.getReport(id).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Links such as /reports/R-1#issue scroll to that section once the report has loaded.
  useEffect(() => {
    if (data && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [data, hash]);

  // Warehouse staff work on their own page for a report.
  if (user.role === 'warehouse') return <Navigate to={`/warehouse/${encodeURIComponent(id)}`} replace />;
  if (error && !data) return <div className="alert error">{error}</div>;
  if (!data) return <p className="muted">Loading…</p>;
  const { report, history } = data;
  const check = data.warehouseCheck;

  // Sent to Warehouse needs a complete, saved issue report and a video (the server checks this too).
  const warehouseMissing = [
    (issueDirty || !issueReportComplete(report)) && 'Issue report',
    !report.VideoURL && 'Video',
  ].filter(Boolean);
  const blocked = (s) => s === WAREHOUSE && warehouseMissing.length > 0;

  const changeStatus = async (status) => {
    setBusy(true);
    setError('');
    try {
      await api.setStatus(report.ReportID, status, notes);
      setNotes('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <h1>Report {report.ReportID}</h1>
        <StatusBadge status={report.HandlingStatus} />
      </div>
      {error && <div className="alert error">{error}</div>}
      {missingSteps(report).length > 0 && (
        <div className="alert warn">
          <strong>Not completed yet.</strong> Still to do: {missingSteps(report).join(', ')}.
        </div>
      )}

      <div className="detail-grid">
        <section className="card">
          <div className="product-head">
            <ProductImage type={report.ProductType} model={report.ProductName} size={56} />
            <h2>{PRODUCT_LABELS[report.ProductType]}</h2>
          </div>
          <dl className="details">
            <dt>AWB</dt><dd>{report.AWB}</dd>
            <dt>Customer</dt><dd>{report.CustomerName}</dd>
            <dt>Customer number</dt><dd>{report.CustomerPhone || '—'}</dd>
            <dt>Serial number</dt><dd>{report.SerialNumber || '—'}</dd>
            <dt>Product</dt><dd>{report.ProductName}</dd>
            <dt>Details from</dt><dd>{report.DetailsSource === 'crm' ? 'Zoho CRM' : 'Manual entry'}</dd>
            <dt>Created</dt><dd>{formatDateTime(report.CreatedAt)} by {agentName(report.CreatedBy)}</dd>
          </dl>
        </section>

        <section className="card">
          <h2>Product inspection</h2>
          <p className="muted small">Set the handling status. Every change is recorded below.</p>
          <div className="status-buttons">
            {appConfig?.statuses.map((s) => (
              <button
                key={s}
                className={`btn ${report.HandlingStatus === s ? 'primary' : 'ghost'}`}
                disabled={busy || report.HandlingStatus === s || blocked(s)}
                title={blocked(s) ? `Save first: ${warehouseMissing.join(', ')}` : undefined}
                onClick={() => changeStatus(s)}
              >
                {s}
              </button>
            ))}
          </div>
          {report.HandlingStatus !== WAREHOUSE && warehouseMissing.length > 0 && (
            <p className="muted small">
              To send to warehouse, first complete and save: <strong>{warehouseMissing.join(' and ')}</strong>
              {warehouseMissing.includes('Issue report') && ' (Issue found, plus category and description if Yes)'}.
            </p>
          )}
          <h3>Status history</h3>
          <ol className="timeline">
            {history.map((h, i) => (
              <li key={i}>
                <strong>{h.FromStatus ? `${h.FromStatus} → ${h.ToStatus}` : h.ToStatus}</strong>
                <span className="muted small"> · {formatDateTime(h.ChangedAt)} · {agentName(h.ChangedBy)}</span>
                {h.Notes && <div className="small">{h.Notes}</div>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      {(report.HandlingStatus === WAREHOUSE || check) && (
        <section className="card">
          <div className="page-head">
            <h2>Warehouse check</h2>
            <VerdictBadge issueValid={check?.IssueValid} />
          </div>
          {!check?.IssueValid ? (
            <p className="muted small">The warehouse has not checked this product yet.</p>
          ) : (
            <dl className="details">
              <dt>Agent's issue valid?</dt><dd><strong>{check.IssueValid}</strong></dd>
              {check.ActualCategory && (<><dt>Actual issue</dt><dd>{check.ActualCategory}</dd></>)}
              {check.CustomIssue && (<><dt>Custom issue</dt><dd className="pre-wrap">{check.CustomIssue}</dd></>)}
              {check.Remarks && (<><dt>Remarks</dt><dd className="pre-wrap">{check.Remarks}</dd></>)}
              <dt>Checked</dt><dd>{formatDateTime(check.CheckedAt)} by {agentName(check.CheckedBy)}</dd>
            </dl>
          )}
          {check?.VideoURL && (
            <p className="small"><a href={check.VideoURL} target="_blank" rel="noreferrer">Watch warehouse video</a> · {formatDateTime(check.VideoUploadedAt)}</p>
          )}
          {user.role === 'admin' && report.HandlingStatus === WAREHOUSE && (
            <Link className="btn ghost small" to={`/warehouse/${encodeURIComponent(report.ReportID)}`}>Open warehouse check</Link>
          )}
        </section>
      )}

      <IssueForm
        key={report.ReportID}
        report={report}
        categories={appConfig?.issueCategories[report.ProductType] || []}
        onDirtyChange={setIssueDirty}
        onSaved={(updated) => setData((d) => ({ ...d, report: updated }))}
      />

      <div className="detail-grid">
        <AssignmentCard report={report} assignments={data.assignments || []} onChanged={load}>
          <label className="assignment-notes">
            Inspection notes (saved with the next status change)
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </label>
        </AssignmentCard>
        <VideoCard report={report} onUploaded={(updated) => setData((d) => ({ ...d, report: updated }))} />
      </div>

      <LabelCard report={report} labelPrints={data.labelPrints || []} onPrinted={load} />
    </>
  );
}
