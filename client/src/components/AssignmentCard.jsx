import { useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/format.js';

// Step 7: admin assigns the report to an agent; everyone sees who is responsible.
export default function AssignmentCard({ report, assignments, onChanged }) {
  const { user, agentName, activeAgents } = useAuth();
  const [agentId, setAgentId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isAdmin = user.role === 'admin';

  const assign = async () => {
    setBusy(true);
    setError('');
    try {
      await api.assign(report.ReportID, agentId);
      setAgentId('');
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>Agent assignment</h2>
      <dl className="details">
        <dt>Responsible agent</dt>
        <dd>{report.AssignedAgent ? <strong>{agentName(report.AssignedAgent)}</strong> : <span className="badge warn">Not assigned</span>}</dd>
        {report.AssignedAt && (
          <>
            <dt>Assigned</dt>
            <dd>{formatDateTime(report.AssignedAt)} by {agentName(report.AssignedBy)}</dd>
          </>
        )}
      </dl>

      {isAdmin && (
        <div className="assign-row">
          <select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
            <option value="">{report.AssignedAgent ? 'Reassign to…' : 'Assign to…'}</option>
            {activeAgents
              .filter((a) => a.id !== report.AssignedAgent)
              .map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <button className="btn primary" disabled={busy || !agentId} onClick={assign}>
            {busy ? 'Saving…' : 'Assign'}
          </button>
        </div>
      )}
      {isAdmin && activeAgents.length === 0 && (
        <p className="muted small">No agent logins yet. Create them with npm run user:create.</p>
      )}
      {error && <div className="alert error">{error}</div>}

      {assignments.length > 0 && (
        <>
          <h3>Assignment history</h3>
          <ol className="timeline">
            {assignments.map((a, i) => (
              <li key={i}>
                <strong>{agentName(a.AgentID)}</strong>
                <span className="muted small"> · {formatDateTime(a.AssignedAt)} · by {agentName(a.AssignedBy)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
