import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import ReportTable from '../components/ReportTable.jsx';
import { PRODUCT_LABELS } from '../utils/format.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProductHistory() {
  const { type } = useParams();
  const { appConfig, activeAgents } = useAuth();
  const [status, setStatus] = useState('');
  const [agent, setAgent] = useState('');
  const [mine, setMine] = useState(false);
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!PRODUCT_LABELS[type]) return;
    setReports(null);
    const params = { productType: type };
    if (status) params.status = status;
    if (mine) params.mine = '1';
    if (agent) params.agent = agent;
    api.listReports(params).then(setReports).catch((e) => setError(e.message));
  }, [type, status, mine, agent]);

  if (!PRODUCT_LABELS[type]) return <Navigate to="/products" replace />;

  return (
    <>
      <div className="page-head">
        <h1>{PRODUCT_LABELS[type]}: issue history</h1>
        <Link className="btn primary" to={`/products/${type}/new`}>Create report</Link>
      </div>
      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {appConfig?.statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={agent} onChange={(e) => setAgent(e.target.value)}>
          <option value="">Any agent</option>
          <option value="unassigned">Not assigned</option>
          {activeAgents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <label className="check">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only my reports
        </label>
      </div>
      {error && <div className="alert error">{error}</div>}
      {reports ? <ReportTable reports={reports} /> : <p className="muted">Loading…</p>}
    </>
  );
}
