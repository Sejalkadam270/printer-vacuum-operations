import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import ProductImage from '../components/ProductImage.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';

// Link to the Reports list with these filters, e.g. reportsLink({ status: 'Attended' }).
const reportsLink = (filters) => `/reports?${new URLSearchParams(Object.entries(filters).filter(([, v]) => v))}`;

function Stat({ label, value, tone, to }) {
  return (
    <Link className={`stat stat-link ${tone || ''}`} to={to} title={`Show ${label.toLowerCase()}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </Link>
  );
}

function CategoryBars({ categories, filters }) {
  const entries = Object.entries(categories).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <p className="muted small">No issues recorded yet.</p>;
  const max = entries[0][1];
  return (
    <ul className="bars">
      {entries.map(([name, count]) => (
        <li key={name}>
          <Link className="bar-link" to={reportsLink({ ...filters, category: name })} title={`Show ${name} reports`}>
            <span className="bar-label">{name}</span>
            <span className="bar-track"><span className="bar-fill" style={{ width: `${(count / max) * 100}%` }} /></span>
            <span className="bar-value">{count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// One product section. When it has several models (e.g. CVC – Mustangg / CVC – Stark),
// a dropdown shows the numbers and issues for one model.
function ProductCard({ type, summary }) {
  const models = Object.keys(summary.models || {});
  const [model, setModel] = useState('');
  const s = (model && summary.models[model]) || summary;
  const base = { productType: type, model };
  return (
    <div className="card product-card">
      <div className="product-head">
        <ProductImage type={type} size={72} />
        <div>
          <h2>{PRODUCT_LABELS[type]}</h2>
          <p className="muted small">
            <Link to={reportsLink({ ...base, today: '1' })}>{s.today} today</Link> ·{' '}
            <Link to={reportsLink(base)}>{s.total} total</Link> ·{' '}
            <Link to={reportsLink({ ...base, issue: 'yes' })}>{s.issuesFound} with issues</Link>
          </p>
        </div>
      </div>
      {models.length > 1 && (
        <select className="model-select" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Product model">
          <option value="">All {PRODUCT_LABELS[type]}</option>
          {models.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      )}
      {models.length === 1 && <p className="small"><strong>{models[0]}</strong></p>}
      <div className="mini-stats">
        <Link className="badge ok" to={reportsLink({ ...base, status: 'Attended' })}>Attended {s.byStatus.Attended}</Link>
        <Link className="badge warn" to={reportsLink({ ...base, status: 'Unattended' })}>Unattended {s.byStatus.Unattended}</Link>
        <Link className="badge info" to={reportsLink({ ...base, status: 'Sent to Warehouse' })}>Warehouse {s.byStatus['Sent to Warehouse']}</Link>
      </div>
      <h3>Issues by category{model ? `: ${model}` : ''}</h3>
      <CategoryBars categories={s.categories} filters={base} />
      <div className="actions">
        <Link className="btn ghost" to={`/products/${type}`}>View history</Link>
        <Link className="btn primary" to={`/products/${type}/new`}>New report</Link>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.dashboard().then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="alert error">{error}</div>;
  if (!data) return <p className="muted">Loading…</p>;

  const { overall, byProduct } = data;
  return (
    <>
      <h1>Dashboard</h1>
      <section className="stats">
        <Stat label="Today's reports" value={overall.today} to={reportsLink({ today: '1' })} />
        <Stat label="Total reports" value={overall.total} to="/reports" />
        <Stat label="Attended" value={overall.byStatus.Attended} tone="ok" to={reportsLink({ status: 'Attended' })} />
        <Stat label="Unattended" value={overall.byStatus.Unattended} tone="warn" to={reportsLink({ status: 'Unattended' })} />
        <Stat label="Sent to Warehouse" value={overall.byStatus['Sent to Warehouse']} tone="info" to={reportsLink({ status: 'Sent to Warehouse' })} />
      </section>

      <section className="product-grid">
        {Object.entries(byProduct).map(([type, s]) => <ProductCard key={type} type={type} summary={s} />)}
      </section>
    </>
  );
}
