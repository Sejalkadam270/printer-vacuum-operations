import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

// Warehouse tracking: the products at the warehouse counted two ways, by product and by the
// issue the agent found while testing.
//   Received             = every product sent to the warehouse
//   Pending verification = not checked yet
//   Verified             = the warehouse check is saved
//   Forwarded            = verified and the agent's issue is valid (goes on for processing;
//                          "issue not valid" products go to the admin instead)

const TABS = [['product', 'Product-wise'], ['issue', 'Issue-wise']];

const isForwarded = (i) => i.checked && i.issueValid === 'Yes';

function group(items, keyOf) {
  const map = new Map();
  for (const i of items) {
    const key = keyOf(i);
    const g = map.get(key) || { name: key, total: 0, pending: 0, verified: 0, forwarded: 0 };
    g.total += 1;
    if (i.checked) g.verified += 1; else g.pending += 1;
    if (isForwarded(i)) g.forwarded += 1;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

const issueName = (i) => (i.issueFound === 'Yes' ? i.category || 'Other' : i.issueFound === 'No' ? 'No issue found' : 'Not recorded');

function Card({ label, value, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

// One bar per row: verified (green) + pending (amber) fill the total; width is relative to the biggest row.
function Chart({ rows, title }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="trk-legend small muted">
        <span><i className="dot ok" /> Verified</span>
        <span><i className="dot warn" /> Pending verification</span>
      </div>
      <ul className="trk-chart">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="trk-name" title={r.name}>{r.name}</span>
            <span className="trk-track" style={{ width: `${(r.total / max) * 100}%` }}>
              <span className="trk-seg ok" style={{ flexGrow: r.verified }} />
              <span className="trk-seg warn" style={{ flexGrow: r.pending }} />
            </span>
            <span className="trk-total">{r.total}</span>
            {r.forwarded > 0 && <span className="badge info">{r.forwarded} fwd</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Table({ rows, nameLabel, totalLabel, totals }) {
  return (
    <section className="card">
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>{nameLabel}</th><th>{totalLabel}</th><th>Pending verification</th><th>Verified</th><th>Forwarded</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td><td>{r.total}</td><td>{r.pending}</td><td>{r.verified}</td><td>{r.forwarded}</td>
              </tr>
            ))}
            <tr className="trk-total-row">
              <td>Total</td><td>{totals.total}</td><td>{totals.pending}</td><td>{totals.verified}</td><td>{totals.forwarded}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function WarehouseTracking() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('product');

  useEffect(() => {
    api.warehouseQueue().then(setItems).catch((e) => setError(e.message));
  }, []);

  const byProduct = useMemo(() => group(items || [], (i) => i.productName || 'Unknown'), [items]);
  const byIssue = useMemo(() => group(items || [], issueName), [items]);

  if (!['warehouse', 'admin'].includes(user.role)) return <Navigate to="/" replace />;

  const all = items || [];
  const totals = {
    total: all.length,
    pending: all.filter((i) => !i.checked).length,
    verified: all.filter((i) => i.checked).length,
    forwarded: all.filter(isForwarded).length,
  };
  const rows = tab === 'product' ? byProduct : byIssue;

  return (
    <>
      <div className="page-head">
        <h1>Warehouse tracking</h1>
        <Link className="btn ghost" to="/warehouse">← Warehouse</Link>
      </div>

      <div className="tabs">
        {TABS.map(([key, label]) => (
          <button key={key} className={`tab ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      {error && <div className="alert error">{error}</div>}
      {!items && !error && <p className="muted">Loading…</p>}
      {items && (
        <>
          <section className="stats stats-4">
            <Card label={tab === 'product' ? 'Total received' : 'Total products'} value={totals.total} />
            <Card label="Pending verification" value={totals.pending} tone="warn" />
            <Card label="Verified" value={totals.verified} tone="ok" />
            <Card label="Forwarded" value={totals.forwarded} tone="info" />
          </section>

          {rows.length === 0 ? (
            <p className="muted">No products at the warehouse yet.</p>
          ) : (
            <>
              <Chart rows={rows} title={tab === 'product' ? 'Products at a glance' : 'Issues at a glance'} />
              <Table
                rows={rows}
                totals={totals}
                nameLabel={tab === 'product' ? 'Product' : 'Issue'}
                totalLabel={tab === 'product' ? 'Total received' : 'Total products'}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
