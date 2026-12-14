import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import ProductImage from '../components/ProductImage.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';

const reportsLink = (filters) =>
  `/reports?${new URLSearchParams(Object.entries(filters).filter(([, v]) => v))}`;

/* ── Top KPI bar ── */
function Stat({ label, value, tone, to }) {
  return (
    <Link className={`stat stat-link ${tone || ''}`} to={to} title={`Show ${label.toLowerCase()}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </Link>
  );
}

/* ── Inline stat chip (inside product card) ── */
function Chip({ value, label, dot }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.82rem', color: 'var(--muted)' }}>
      {dot && (
        <span style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 22, height: 22, borderRadius: 6,
          background: dot === 'red' ? 'var(--error-bg)' : dot === 'blue' ? 'var(--periwinkle-bg)' : 'var(--bg)',
          color: dot === 'red' ? 'var(--error)' : dot === 'blue' ? 'var(--navy)' : 'var(--muted)',
          fontWeight: 700, fontSize: '0.78rem',
        }}>{value}</span>
      )}
      {!dot && (
        <span style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 22, height: 22, borderRadius: 6,
          background: 'var(--bg)', color: 'var(--text)',
          fontWeight: 700, fontSize: '0.78rem',
        }}>{value}</span>
      )}
      <span>{label}</span>
    </span>
  );
}

/* ── Large status badge pill ── */
function StatusPill({ color, dot, label, count, to }) {
  const colors = {
    green:  { bg: '#E8F7EF', text: '#2E7D52', dot: '#2E7D52' },
    amber:  { bg: '#FEF4E0', text: '#B07012', dot: '#D4860E' },
    blue:   { bg: '#EBF0FB', text: '#5872B8', dot: '#8FA6E0' },
  };
  const c = colors[color] || colors.blue;
  return (
    <Link
      to={to}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
        padding: '0.42rem 0.9rem',
        borderRadius: 999, background: c.bg,
        textDecoration: 'none', flexShrink: 0,
        transition: 'filter .15s',
      }}
      onMouseEnter={e => e.currentTarget.style.filter = 'brightness(.93)'}
      onMouseLeave={e => e.currentTarget.style.filter = ''}
    >
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
      <span style={{ color: c.text, fontWeight: 600, fontSize: '0.85rem' }}>{label}</span>
      <span style={{ color: c.text, fontWeight: 700, fontSize: '0.9rem' }}>{count}</span>
    </Link>
  );
}

/* ── Category bars ── */
function CategoryBars({ categories, filters }) {
  const entries = Object.entries(categories).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: '0.5rem 0' }}>No issues recorded yet.</p>;
  const total = entries.reduce((s, [, n]) => s + n, 0);
  const max   = entries[0][1];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginTop: '0.5rem' }}>
      {entries.map(([name, count]) => (
        <Link
          key={name}
          to={reportsLink({ ...filters, category: name })}
          style={{ display: 'grid', gridTemplateColumns: '8rem 1fr auto', alignItems: 'center', gap: '0.75rem', textDecoration: 'none', color: 'inherit' }}
        >
          <span style={{ fontSize: '0.84rem', color: 'var(--text)' }}>{name}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--muted)', whiteSpace: 'nowrap', minWidth: '6.5rem' }}>
              {count} {count === 1 ? 'issue' : 'issues'} ({Math.round((count / total) * 100)}%)
            </span>
            <div style={{ flex: 1, background: 'var(--bg)', borderRadius: 999, height: 8, overflow: 'hidden' }}>
              <div style={{ width: `${(count / max) * 100}%`, height: '100%', background: 'var(--periwinkle)', borderRadius: 999 }} />
            </div>
          </div>
          <span style={{
            minWidth: 28, height: 28, borderRadius: 8,
            background: 'var(--periwinkle-bg)', color: 'var(--navy)',
            fontWeight: 700, fontSize: '0.82rem',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          }}>{count}</span>
        </Link>
      ))}
    </div>
  );
}

/* ── Three-dot menu ── */
function ThreeDotMenu({ type }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          background: 'none', border: 'none', cursor: 'pointer',
          color: 'var(--muted)', fontSize: '1.1rem', padding: '4px 6px',
          borderRadius: 6, lineHeight: 1,
          transition: 'background .15s',
        }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg)'}
        onMouseLeave={e => e.currentTarget.style.background = 'none'}
      >⋯</button>
      {open && (
        <div style={{
          position: 'absolute', right: 0, top: '110%',
          background: 'var(--card)', border: '1px solid var(--line)',
          borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)',
          minWidth: 160, zIndex: 10,
        }}>
          {[
            { label: '📋 View all reports', action: () => navigate(reportsLink({ productType: type })) },
            { label: '📊 View history',      action: () => navigate(`/products/${type}`) },
            { label: '➕ New report',         action: () => navigate(`/products/${type}/new`) },
          ].map(({ label, action }) => (
            <button
              key={label}
              onClick={() => { setOpen(false); action(); }}
              style={{
                display: 'block', width: '100%', textAlign: 'left',
                padding: '0.6rem 0.9rem', background: 'none', border: 'none',
                cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text)',
                transition: 'background .12s',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg)'}
              onMouseLeave={e => e.currentTarget.style.background = 'none'}
            >{label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Product card ── */
function ProductCard({ type, summary }) {
  const models  = Object.keys(summary.models || {});
  const [model, setModel] = useState(models.length === 1 ? models[0] : '');
  const s       = (model && summary.models[model]) || summary;
  const base    = { productType: type, model };
  const label   = PRODUCT_LABELS[type];

  return (
    <div className="card product-card" style={{ padding: 0, overflow: 'hidden' }}>

      {/* ── Header ── */}
      <div style={{ padding: '1.35rem 1.35rem 1rem' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
          <ProductImage type={type} model={model} size={72} />

          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Title row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 700 }}>{label}</h2>
              <ThreeDotMenu type={type} />
            </div>

            {/* Stat chips + model badge */}
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem', marginTop: '0.45rem' }}>
              <Chip value={s.today}       label="Today"      />
              <Chip value={s.total}       label="Total"      dot="blue" />
              <Chip value={s.issuesFound} label="With Issues" dot="red" />

              {/* Spacer then model badge/selector */}
              <div style={{ marginLeft: 'auto' }}>
                {models.length > 1 ? (
                  <select
                    value={model}
                    onChange={e => setModel(e.target.value)}
                    style={{
                      border: '1.5px solid var(--line)', borderRadius: 999,
                      padding: '0.25rem 0.75rem', fontSize: '0.8rem',
                      fontWeight: 600, background: 'var(--card)', color: 'var(--text)',
                      cursor: 'pointer',
                    }}
                  >
                    <option value="">All {label}</option>
                    {models.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                ) : models.length === 1 ? (
                  <span style={{
                    border: '1.5px solid var(--line)', borderRadius: 999,
                    padding: '0.25rem 0.8rem', fontSize: '0.8rem', fontWeight: 600,
                    color: 'var(--text)', background: 'var(--card)',
                  }}>{models[0]}</span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Divider ── */}
      <div style={{ height: 1, background: 'var(--line)', margin: '0 1.35rem' }} />

      {/* ── Body ── */}
      <div style={{ padding: '1rem 1.35rem 1.35rem' }}>

        {/* Model name label */}
        {model && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.9rem' }}>
            <span style={{ fontWeight: 700, fontSize: '1rem' }}>{model}</span>
            <span style={{
              background: 'var(--bg)', color: 'var(--muted)',
              borderRadius: 999, padding: '0.15rem 0.6rem',
              fontSize: '0.75rem', fontWeight: 600,
            }}>Model</span>
          </div>
        )}

        {/* Status pills */}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.1rem' }}>
          <StatusPill color="green" label="Attended"   count={s.byStatus.Attended}             to={reportsLink({ ...base, status: 'Attended' })} />
          <StatusPill color="amber" label="Unattended" count={s.byStatus.Unattended}           to={reportsLink({ ...base, status: 'Unattended' })} />
          <StatusPill color="blue"  label="Warehouse"  count={s.byStatus['Sent to Warehouse']} to={reportsLink({ ...base, status: 'Sent to Warehouse' })} />
        </div>

        {/* Issues by category */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.6rem' }}>
          <span style={{ fontSize: '0.95rem' }}>⚠️</span>
          <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Issues by Category</span>
        </div>
        <CategoryBars categories={s.categories} filters={base} />

        {/* Footer buttons */}
        <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginTop: '1.2rem' }}>
          <Link className="btn ghost" to={`/products/${type}`} style={{ gap: '0.4rem' }}>
            🕐 View history
          </Link>
          <Link className="btn primary" to={`/products/${type}/new`} style={{ gap: '0.4rem' }}>
            + New report
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ── Dashboard ── */
export default function Dashboard() {
  const [data,  setData]  = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.dashboard().then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="alert error">{error}</div>;
  if (!data)  return <p className="muted">Loading…</p>;

  const { overall, byProduct } = data;
  return (
    <>
      <h1>Dashboard</h1>
      <section className="stats">
        <Stat label="Today's reports"  value={overall.today}                      to={reportsLink({ today: '1' })} />
        <Stat label="Total reports"    value={overall.total}                      to="/reports" />
        <Stat label="Attended"         value={overall.byStatus.Attended}          tone="ok"   to={reportsLink({ status: 'Attended' })} />
        <Stat label="Unattended"       value={overall.byStatus.Unattended}        tone="warn" to={reportsLink({ status: 'Unattended' })} />
        <Stat label="Sent to Warehouse" value={overall.byStatus['Sent to Warehouse']} tone="info" to={reportsLink({ status: 'Sent to Warehouse' })} />
      </section>

      <section className="product-grid">
        {Object.entries(byProduct).map(([type, s]) => (
          <ProductCard key={type} type={type} summary={s} />
        ))}
      </section>
    </>
  );
}
