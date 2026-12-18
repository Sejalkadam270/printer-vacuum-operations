import { Link } from 'react-router-dom';

// Warehouse agreement: how often the warehouse agreed with the agent's issue report.
// g = { agreed, checked, waiting, rate } (rate is null until something is checked).

const pct = (g) => (g?.rate == null ? '—' : `${g.rate}%`);

// Table cell: "80% (8 of 10)" with a small bar, and "2 waiting for check" below.
export function AgreementCell({ g }) {
  return (
    <div>
      {g?.checked ? (
        <span className="rate">
          <span className="bar-track"><span className="bar-fill" style={{ width: `${g.rate}%` }} /></span>
          {pct(g)} <span className="muted small">({g.agreed} of {g.checked})</span>
        </span>
      ) : <span className="muted">—</span>}
      {g?.waiting > 0 && <div className="muted small">{g.waiting} waiting for check</div>}
    </div>
  );
}

// Stat card: "80%" big, "8 of 10 checked · 2 waiting" below. With `to`, the card is a link.
export function AgreementStat({ g, label = 'Warehouse agreement', to }) {
  const body = (
    <>
      <div className="stat-value">{pct(g)}</div>
      <div className="stat-label">{label}</div>
      <div className="muted small">{g?.agreed || 0} of {g?.checked || 0} checked{g?.waiting ? ` · ${g.waiting} waiting` : ''}</div>
    </>
  );
  const title = "How often the warehouse agreed with the agent's issue report";
  return to
    ? <Link className="stat stat-link info" to={to} title={title}>{body}</Link>
    : <div className="stat info" title={title}>{body}</div>;
}
