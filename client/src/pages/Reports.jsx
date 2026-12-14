import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import ReportTable from '../components/ReportTable.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';

// All reports, filtered by the address (?today=1&status=Attended&productType=printer...).
// Every number on the dashboard links here with the matching filters.

const FILTER_KEYS = ['today', 'status', 'productType', 'model', 'issue', 'category'];

export default function Reports() {
  const { appConfig } = useAuth();
  const [params, setParams] = useSearchParams();
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');

  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']));
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();

  useEffect(() => {
    setReports(null);
    setError('');
    api.listReports(Object.fromEntries(new URLSearchParams(query))).then(setReports).catch((e) => setError(e.message));
  }, [query]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    // A model or category belongs to one product type; drop it when the type changes.
    if (key === 'productType') { next.delete('model'); next.delete('category'); }
    setParams(next);
  };

  // Title from the active filters, e.g. "Today's reports · Printers · Attended".
  const parts = [
    filters.today ? "Today's reports" : 'All reports',
    filters.productType && PRODUCT_LABELS[filters.productType],
    filters.model,
    filters.status,
    filters.issue === 'yes' && 'With issues',
    filters.category,
  ].filter(Boolean);
  const active = FILTER_KEYS.some((k) => filters[k]);
  const models = filters.productType ? appConfig?.productModels?.[filters.productType] || [] : [];

  return (
    <>
      <div className="page-head">
        <h1>{parts.join(' · ')}</h1>
        <Link className="btn ghost" to="/">← Dashboard</Link>
      </div>

      <div className="filters">
        <select value={filters.today ? '1' : ''} onChange={(e) => setFilter('today', e.target.value)}>
          <option value="">Any date</option>
          <option value="1">Today</option>
        </select>
        <select value={filters.productType} onChange={(e) => setFilter('productType', e.target.value)}>
          <option value="">All products</option>
          {Object.entries(PRODUCT_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        {models.length > 1 && (
          <select value={filters.model} onChange={(e) => setFilter('model', e.target.value)}>
            <option value="">All models</option>
            {models.map((m) => <option key={m}>{m}</option>)}
          </select>
        )}
        <select value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          {appConfig?.statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={filters.issue} onChange={(e) => setFilter('issue', e.target.value)}>
          <option value="">Issue or not</option>
          <option value="yes">With issues</option>
        </select>
        {filters.category && (
          <button className="btn ghost small" onClick={() => setFilter('category', '')}>Category: {filters.category} ✕</button>
        )}
        {active && <button className="btn ghost small" onClick={() => setParams({})}>Clear filters</button>}
      </div>

      {error && <div className="alert error">{error}</div>}
      {!reports && !error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '1.5rem 0', color: 'var(--muted)' }}>
          <span style={{ fontSize: '1.1rem' }}>⏳</span> Loading reports…
        </div>
      )}
      {reports && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
            <span style={{
              background: 'var(--navy)', color: '#fff',
              borderRadius: '999px', fontSize: '0.78rem', fontWeight: 700,
              padding: '0.2rem 0.75rem',
            }}>
              {reports.length} {reports.length === 1 ? 'report' : 'reports'}
            </span>
            {active && <span className="muted small">filtered</span>}
          </div>
          <ReportTable reports={reports} showProduct />
        </>
      )}
    </>
  );
}
