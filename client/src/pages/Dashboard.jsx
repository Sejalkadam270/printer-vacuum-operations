import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import ProductImage from '../components/ProductImage.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';

function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function CategoryBars({ categories }) {
  const entries = Object.entries(categories).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <p className="muted small">No issues recorded yet.</p>;
  const max = entries[0][1];
  return (
    <ul className="bars">
      {entries.map(([name, count]) => (
        <li key={name}>
          <span className="bar-label">{name}</span>
          <span className="bar-track"><span className="bar-fill" style={{ width: `${(count / max) * 100}%` }} /></span>
          <span className="bar-value">{count}</span>
        </li>
      ))}
    </ul>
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
        <Stat label="Today's reports" value={overall.today} />
        <Stat label="Total reports" value={overall.total} />
        <Stat label="Attended" value={overall.byStatus.Attended} tone="ok" />
        <Stat label="Unattended" value={overall.byStatus.Unattended} tone="warn" />
        <Stat label="Sent to Warehouse" value={overall.byStatus['Sent to Warehouse']} tone="info" />
      </section>

      <section className="product-grid">
        {Object.entries(byProduct).map(([type, s]) => (
          <div className="card product-card" key={type}>
            <div className="product-head">
              <ProductImage type={type} size={72} />
              <div>
                <h2>{PRODUCT_LABELS[type]}</h2>
                <p className="muted small">{s.today} today · {s.total} total · {s.issuesFound} with issues</p>
              </div>
            </div>
            <div className="mini-stats">
              <span className="badge ok">Attended {s.byStatus.Attended}</span>
              <span className="badge warn">Unattended {s.byStatus.Unattended}</span>
              <span className="badge info">Warehouse {s.byStatus['Sent to Warehouse']}</span>
            </div>
            <h3>Issues by category</h3>
            <CategoryBars categories={s.categories} />
            <div className="actions">
              <Link className="btn ghost" to={`/products/${type}`}>View history</Link>
              <Link className="btn primary" to={`/products/${type}/new`}>New report</Link>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
