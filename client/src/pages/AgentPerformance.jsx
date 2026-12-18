import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import DateFilter, { presetRange } from '../components/DateFilter.jsx';
import { formatDateTime } from '../utils/format.js';
import { AgreementCell, AgreementStat } from '../components/Agreement.jsx';

// Step 11 (admins only): per-agent performance. A report is Completed only when it is
// fully documented: status Attended / Sent to Warehouse + issue report saved + video uploaded.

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

      <DateFilter preset={preset} onPreset={setPreset} custom={custom} onCustom={setCustom} />
      <p className="muted small">
        Reports are counted by the day they were assigned. <strong>Completed</strong> = status Attended or Sent to Warehouse,
        issue report saved and video uploaded. Anything missing counts as <strong>Pending</strong>.
        {' '}<strong>Agreement</strong> = how often the warehouse said the agent's issue report was correct
        (counted by the day the warehouse checked it; products still waiting are not counted).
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
            <AgreementStat g={data.agreement} />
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
                    <th title="How often the warehouse agreed with the agent's issue report">Agreement</th>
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
                      <td>
                        <AgreementCell g={{ agreed: a.agreed, checked: a.checked, waiting: a.waitingCheck, rate: a.agreementRate }} />
                        {a.checked - a.agreed > 0 && (
                          <Link
                            className="small"
                            to={`/warehouse-tracking?${new URLSearchParams({ tab: 'wrong', agent: a.id, ...(range.from && { from: range.from }), ...(range.to && { to: range.to }) })}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {a.checked - a.agreed} wrong · view
                          </Link>
                        )}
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
