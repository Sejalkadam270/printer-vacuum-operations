import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDateTime } from '../utils/format.js';

// Step 11 (admins only): per-agent performance. A report is Completed only when it is
// fully documented: status Attended / Sent to Warehouse + issue report saved + video uploaded.

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function presetRange(preset) {
  const now = new Date();
  const today = ymd(now);
  if (preset === 'today') return { from: today, to: today };
  if (preset === '7d') return { from: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), to: today };
  if (preset === 'month') return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  return {}; // all time
}

const PRESETS = [
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['month', 'This month'],
  ['all', 'All time'],
  ['custom', 'Custom'],
];

function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export default function AgentPerformance() {
  const { user } = useAuth();
  const [preset, setPreset] = useState('month');
  const [custom, setCustom] = useState(() => presetRange('month'));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState('');

  const range = useMemo(() => (preset === 'custom' ? custom : presetRange(preset)), [preset, custom]);

  useEffect(() => {
    if (user.role !== 'admin') return;
    setData(null);
    setError('');
    const params = {};
    if (range.from) params.from = range.from;
    if (range.to) params.to = range.to;
    api.agentPerformance(params).then(setData).catch((e) => setError(e.message));
  }, [range.from, range.to, user.role]);

  if (user.role !== 'admin') return <Navigate to="/" replace />;

  const agent = data?.agents.find((a) => a.id === selected);
  const t = data?.totals;

  return (
    <>
      <h1>Agent performance</h1>

      <div className="date-filters">
        {PRESETS.map(([key, label]) => (
          <button key={key} className={`btn small ${preset === key ? 'primary' : 'ghost'}`} onClick={() => setPreset(key)}>{label}</button>
        ))}
        {preset === 'custom' && (
          <>
            <input type="date" value={custom.from || ''} max={custom.to || undefined} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
            <span className="muted">to</span>
            <input type="date" value={custom.to || ''} min={custom.from || undefined} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
          </>
        )}
      </div>
      <p className="muted small">
        Reports are counted by the day they were assigned. <strong>Completed</strong> = status Attended or Sent to Warehouse,
        issue report saved and video uploaded. Anything missing counts as <strong>Pending</strong>.
      </p>

      {error && <div className="alert error">{error}</div>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && (
        <>
          <section className="stats">
            <Stat label="Assigned" value={t.totalAssigned} />
            <Stat label="Assigned today" value={t.todayAssigned} />
            <Stat label="Completed" value={t.completed} tone="ok" />
            <Stat label="Pending" value={t.pending} tone="warn" />
            <Stat label="Attended" value={t.attended} tone="ok" />
            <Stat label="Unattended" value={t.unattended} tone="warn" />
            <Stat label="Sent to Warehouse" value={t.sentToWarehouse} tone="info" />
            <Stat label="Not assigned" value={t.unassigned} />
          </section>

          {data.agents.length === 0 ? (
            <p className="muted">No agents yet. Create agent logins with npm run user:create.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Agent</th><th>Assigned</th><th>Today</th><th>Completed</th><th>Pending</th>
                    <th>Attended</th><th>Unattended</th><th>Warehouse</th><th>Videos</th><th>Labels printed</th><th>Completion</th>
                  </tr>
                </thead>
                <tbody>
                  {data.agents.map((a) => (
                    <tr
                      key={a.id}
                      className={`clickable ${selected === a.id ? 'selected' : ''}`}
                      onClick={() => setSelected((s) => (s === a.id ? '' : a.id))}
                      title="Show this agent's pending reports"
                    >
                      <td><strong>{a.name}</strong>{!a.active && <span className="muted small"> (inactive)</span>}</td>
                      <td>{a.totalAssigned}</td>
                      <td>{a.todayAssigned}</td>
                      <td>{a.completed}</td>
                      <td>{a.pending > 0 ? <span className="badge warn">{a.pending}</span> : 0}</td>
                      <td>{a.attended}</td>
                      <td>{a.unattended}</td>
                      <td>{a.sentToWarehouse}</td>
                      <td>{a.videosUploaded}</td>
                      <td>{a.labelsPrinted}</td>
                      <td>
                        <span className="rate">
                          <span className="bar-track"><span className="bar-fill" style={{ width: `${a.completionRate}%` }} /></span>
                          {a.completionRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {agent && (
            <section className="card" style={{ marginTop: '1rem' }}>
              <h2>{agent.name}: pending reports ({agent.pendingReports.length})</h2>
              {agent.pendingReports.length === 0 ? (
                <p className="muted small">Nothing pending in this period.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Assigned</th><th>AWB</th><th>Customer</th><th>Type</th><th>Status</th><th>Still missing</th></tr>
                    </thead>
                    <tbody>
                      {agent.pendingReports.map((r) => (
                        <tr key={r.id}>
                          <td>{formatDateTime(r.assignedAt)}</td>
                          <td><Link to={`/reports/${r.id}`}>{r.awb}</Link></td>
                          <td>{r.customer}</td>
                          <td>{r.productType === 'printer' ? 'Printer' : 'Vacuum'}</td>
                          <td><StatusBadge status={r.status} /></td>
                          <td>{r.missing.map((m) => <span key={m} className="badge warn missing">{m}</span>)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}
