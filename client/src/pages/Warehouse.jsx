import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { awbFromScan } from '../utils/scan.js';
import { useAuth } from '../context/AuthContext.jsx';
import TargetCard from '../components/TargetCard.jsx';
import ProductImage from '../components/ProductImage.jsx';
import { formatDateTime, PRODUCT_LABELS } from '../utils/format.js';

// Warehouse home: scan an AWB to open the product, a dashboard of what's at the warehouse,
// and the list of products waiting for a check / already checked.

// The barcode library is large, so it loads only when the camera is opened.
const CameraScanner = lazy(() => import('../components/CameraScanner.jsx'));

const TYPE_SHORT = { printer: 'Printer', vacuum: 'Vacuum' };
const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// The lists on this page. The number cards, product badges and tabs all use these, so a
// number always matches the list it opens.
const VIEWS = {
  pending: { label: 'Waiting for check', empty: 'Nothing waiting for a check.', match: (i) => !i.checked },
  receivedToday: { label: 'Received today', empty: 'Nothing received today.', match: (i) => i.sentAt.slice(0, 10) === todayYmd() },
  checkedToday: { label: 'Checked today', empty: 'Nothing checked today.', match: (i) => i.checkedAt.slice(0, 10) === todayYmd() },
  valid: { label: 'Issue valid', empty: 'No valid issues yet.', match: (i) => i.issueValid === 'Yes' },
  notValid: { label: 'Issue not valid', empty: 'No issues marked not valid.', match: (i) => i.issueValid === 'No' },
  all: { label: 'All', empty: 'Nothing at the warehouse.', match: () => true },
};

export function VerdictBadge({ issueValid }) {
  if (issueValid === 'Yes') return <span className="badge ok">Issue valid</span>;
  if (issueValid === 'No') return <span className="badge error">Issue not valid</span>;
  return <span className="badge warn">Waiting for check</span>;
}

function VideoLink({ url }) {
  if (!url) return <span className="muted">—</span>;
  return <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Watch</a>;
}

function Stat({ label, value, tone, onClick }) {
  return (
    <div className={`stat ${tone || ''} ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

// Scan / type an AWB and jump straight to that product's warehouse check.
// productType (optional): only accept that product's AWBs (the "New report" screen per product).
export function ScanAwb({ awbPattern, productType, title = 'Scan AWB' }) {
  const navigate = useNavigate();
  const [awb, setAwb] = useState('');
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { tone, text, reports? }

  const find = useCallback(async (raw) => {
    const value = awbFromScan(raw).toUpperCase();
    setAwb(value);
    setMessage(null);
    if (awbPattern && !new RegExp(awbPattern).test(value)) {
      setMessage({ tone: 'error', text: 'Invalid AWB number: use 6–25 letters or digits.' });
      return;
    }
    setBusy(true);
    try {
      const { reports } = await api.warehouseFindAwb(value);
      if (!reports.length) return setMessage({ tone: 'error', text: `No report found for AWB ${value}.` });
      // On a product's screen, an AWB of the other product is refused.
      if (productType && !reports.some((r) => r.productType === productType)) {
        const other = reports[0];
        return setMessage({
          tone: 'error',
          text: `AWB ${value} is for ${other.productName}, which is a ${PRODUCT_LABELS[other.productType] || other.productType} product. You can't check it under ${PRODUCT_LABELS[productType]}.`,
        });
      }
      const atWarehouse = reports.filter((r) => r.status === 'Sent to Warehouse' && (!productType || r.productType === productType));
      if (atWarehouse.length) return navigate(`/warehouse/${encodeURIComponent(atWarehouse[0].id)}`);
      setMessage({ tone: 'warn', text: `AWB ${value} has not been sent to the warehouse yet.`, reports });
    } catch (err) {
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }, [awbPattern, navigate, productType]);

  const onDetected = useCallback((text) => {
    setCamera(false);
    find(text);
  }, [find]);

  return (
    <section className="card">
      <h2>{title}</h2>
      <form className="awb-row" onSubmit={(e) => { e.preventDefault(); find(awb); }}>
        <input
          className="awb-input"
          placeholder="Scan with USB scanner or type AWB, then press Enter"
          value={awb}
          onChange={(e) => { setAwb(e.target.value); setMessage(null); }}
          autoFocus
        />
        <button className="btn primary" disabled={busy || !awb.trim()}>{busy ? 'Finding…' : 'Find'}</button>
        <button type="button" className="btn ghost" onClick={() => setCamera((c) => !c)}>
          {camera ? 'Close camera' : 'Use camera'}
        </button>
      </form>
      {camera && (
        <Suspense fallback={<p className="muted small">Starting camera…</p>}>
          <CameraScanner onDetected={onDetected} onClose={() => setCamera(false)} />
        </Suspense>
      )}
      {message && (
        <div className={`alert ${message.tone}`}>
          {message.text}
          {message.reports && (
            <ul>
              {message.reports.map((r) => (
                <li key={r.id}>{r.productName} · {r.customer} · status: <strong>{r.status}</strong></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function Dashboard({ items, onShow }) {
  const { user } = useAuth();
  const count = (view, rows = items) => rows.filter(VIEWS[view].match).length;
  const stat = (view, tone) => <Stat label={VIEWS[view].label} value={count(view)} tone={tone} onClick={() => onShow(view)} />;

  return (
    <>
      <section className="stats">
        {stat('pending', 'warn')}
        {stat('receivedToday')}
        {stat('checkedToday')}
        {stat('valid', 'ok')}
        {stat('notValid', 'info')}
      </section>

      <section className="product-grid">
        {Object.entries(PRODUCT_LABELS).map(([type, label]) => {
          const rows = items.filter((i) => i.productType === type);
          const cats = {};
          for (const r of rows) if (r.issueFound === 'Yes' && r.category) cats[r.category] = (cats[r.category] || 0) + 1;
          const entries = Object.entries(cats).sort((a, b) => b[1] - a[1]);
          const max = entries[0]?.[1] || 1;
          return (
            <div className="card product-card" key={type}>
              <div className="product-head">
                <ProductImage type={type} size={64} />
                <div>
                  <h2>{label}</h2>
                  <p className="muted small">{rows.length} at warehouse · {count('receivedToday', rows)} today</p>
                </div>
              </div>
              <div className="mini-stats">
                <button className="badge warn badge-btn" onClick={() => onShow('pending', type)}>Waiting {count('pending', rows)}</button>
                <button className="badge ok badge-btn" onClick={() => onShow('valid', type)}>Valid {count('valid', rows)}</button>
                <button className="badge error badge-btn" onClick={() => onShow('notValid', type)}>Not valid {count('notValid', rows)}</button>
              </div>
              <h3>Agents' issues</h3>
              {entries.length === 0 ? (
                <p className="muted small">No issues yet.</p>
              ) : (
                <ul className="bars wide">
                  {entries.map(([name, count]) => (
                    <li key={name}>
                      <span className="bar-label">{name}</span>
                      <span className="bar-track"><span className="bar-fill" style={{ width: `${(count / max) * 100}%` }} /></span>
                      <span className="bar-value">{count}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="actions">
                <button className="btn ghost" onClick={() => onShow('all', type)}>View history</button>
                {/* Warehouse users don't create reports; admins keep the button. */}
                {user.role !== 'warehouse' && <Link className="btn primary" to={`/warehouse/new/${type}`}>New report</Link>}
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}

export default function Warehouse() {
  const { user, appConfig } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [view, setView] = useState('pending'); // a key of VIEWS
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.warehouseQueue().then(setItems).catch((e) => setError(e.message));
  }, []);

  if (!['warehouse', 'admin'].includes(user.role)) return <Navigate to="/" replace />;

  const ofType = (items || []).filter((i) => !type || i.productType === type);
  const q = search.trim().toLowerCase();
  const shown = ofType.filter(VIEWS[view].match).filter(
    (i) => !q || [i.awb, i.customer, i.productName].some((v) => String(v).toLowerCase().includes(q))
  );
  // Used by the dashboard: show a list (and optionally one product) and scroll to it.
  const show = (v, t = '') => {
    setView(v);
    setType(t);
    setSearch('');
    document.getElementById('warehouse-list')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      <h1>Warehouse</h1>
      {user.role === 'warehouse' && <TargetCard />}

      <ScanAwb awbPattern={appConfig?.awbPattern} />

      {error && <div className="alert error">{error}</div>}
      {!items && !error && <p className="muted">Loading…</p>}
      {items && <Dashboard items={items} onShow={show} />}

      <div className="tabs" id="warehouse-list">
        {Object.entries(VIEWS).map(([key, { label, match }]) => (
          <button key={key} className={`tab ${view === key ? 'active' : ''}`} onClick={() => setView(key)}>
            {label} ({ofType.filter(match).length})
          </button>
        ))}
      </div>

      <div className="filters">
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All products</option>
          {Object.entries(PRODUCT_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <input className="search" placeholder="Search AWB, customer or product…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {items && shown.length === 0 && (
        <p className="muted">{q ? 'No products match your search.' : VIEWS[view].empty}</p>
      )}
      {shown.length > 0 && (
        <>
        <div className="table-wrap wh-table">
          <table>
            <thead>
              <tr>
                <th>Sent</th><th>AWB</th><th>Product</th><th>Customer</th><th>Issue</th><th>Agent</th><th>Agent video</th><th>Warehouse video</th><th>Result</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id} className="clickable" onClick={() => navigate(`/warehouse/${i.id}`)}>
                  <td>{formatDateTime(i.sentAt)}</td>
                  <td><Link to={`/warehouse/${i.id}`} onClick={(e) => e.stopPropagation()}>{i.awb}</Link></td>
                  <td>{i.productName} <span className="muted small">({TYPE_SHORT[i.productType] || i.productType})</span></td>
                  <td>{i.customer}</td>
                  <td>
                    {/* The warehouse's actual issue wins; the agent's original stays visible below it. */}
                    {i.actualCategory && i.actualCategory !== i.category ? (
                      <>
                        {i.actualCategory}
                        <div className="muted small">Agent: {i.issueFound === 'Yes' ? i.category : i.issueFound === 'No' ? 'No issue' : '—'}</div>
                      </>
                    ) : i.issueFound === 'Yes' ? i.category : i.issueFound === 'No' ? <span className="muted">No issue</span> : '—'}
                  </td>
                  <td>{i.agent}</td>
                  <td><VideoLink url={i.videoURL} /></td>
                  <td>{i.warehouseVideoURL
                    ? <VideoLink url={i.warehouseVideoURL} />
                    : <Link to={`/warehouse/${i.id}`} onClick={(e) => e.stopPropagation()}>Record</Link>}</td>
                  <td>
                    <VerdictBadge issueValid={i.issueValid} />
                    {i.checked && <div className="muted small">{i.checkedBy} · {formatDateTime(i.checkedAt)}</div>}
                    {(i.actualCategory || i.customIssue) && (
                      <div className="small">Found: {[i.actualCategory, i.customIssue].filter(Boolean).join(' · ')}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="wh-cards">
          {shown.map((i) => (
            <article key={i.id} className="wh-card">
              <div className="wh-card-top">
                <Link className="wh-card-awb" to={`/warehouse/${i.id}`}>{i.awb}</Link>
                <VerdictBadge issueValid={i.issueValid} />
              </div>
              <div className="wh-card-meta">
                <span className="wh-card-customer">{i.customer}</span>
                <span className="muted"> · {i.productName} ({TYPE_SHORT[i.productType] || i.productType})</span>
              </div>
              <div className="wh-card-meta muted small">Sent {formatDateTime(i.sentAt)} by {i.agent}</div>
              <div className="wh-card-issue">
                {i.issueFound === 'Yes' && <span className="tc-issue-yes">▲ Agent's issue: {i.category || 'Yes'}</span>}
                {i.issueFound === 'No' && <span className="tc-issue-no">Agent found no issue</span>}
                {i.issueFound !== 'Yes' && i.issueFound !== 'No' && <span className="muted">Agent's issue not recorded</span>}
              </div>
              {(i.actualCategory || i.customIssue) && (
                <div className="small">Found: {[i.actualCategory, i.customIssue].filter(Boolean).join(' · ')}</div>
              )}
              {i.checked && <div className="muted small">Checked by {i.checkedBy} · {formatDateTime(i.checkedAt)}</div>}
              <div className="wh-card-videos">
                <span>Agent video: <VideoLink url={i.videoURL} /></span>
                <span>Warehouse video: {i.warehouseVideoURL
                  ? <VideoLink url={i.warehouseVideoURL} />
                  : <Link to={`/warehouse/${i.id}`}>Record</Link>}</span>
              </div>
              <div className="actions">
                <Link className="btn primary small" to={`/warehouse/${i.id}`}>{i.checked ? 'Open check' : 'Check product'}</Link>
              </div>
            </article>
          ))}
        </div>
        </>
      )}
    </>
  );
}
