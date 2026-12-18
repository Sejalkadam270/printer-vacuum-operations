import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

// Admin: daily targets. A default per role, an optional own number per person, and everyone's
// progress today. Agents count products sent to the warehouse; warehouse users count first checks.

const ROLE_LABEL = { agent: 'Agents', warehouse: 'Warehouse' };
const UNIT = { agent: 'products sent to warehouse a day', warehouse: 'first checks a day' };
const asTarget = (v) => (String(v).trim() === '' ? null : Number(v));

function NumberSave({ value, onSave, placeholder, label }) {
  const [v, setV] = useState(value ?? '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setV(value ?? ''); }, [value]);
  const dirty = String(v) !== String(value ?? '');
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await onSave(asTarget(v)); } finally { setBusy(false); }
  };
  return (
    <form className="target-input" onSubmit={save}>
      <input type="number" min={1} max={1000} value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={label} />
      <button className="btn ghost small" disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</button>
    </form>
  );
}

export default function TargetSettings() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = () => api.targets().then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (body, what) => {
    setError('');
    setMessage('');
    try {
      await api.setTarget(body);
      setMessage(`${what} saved.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="card">
      <h2>🎯 Daily targets</h2>
      <p className="muted small">
        Agents: products sent to the warehouse today. Warehouse: first checks saved today (corrections don't count).
        A person's own number replaces the default; leave it empty to use the default. Empty default = no target.
      </p>
      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data?.tabMissing && (
        <div className="alert warn">The <strong>DailyTargets</strong> tab is missing in the Sheet. Run <code>npm run sheet:init</code> in the server folder, then reload.</div>
      )}
      {data && (
        <>
          <div className="target-defaults">
            {['agent', 'warehouse'].map((role) => (
              <label key={role}>
                Default for all {ROLE_LABEL[role].toLowerCase()} <span className="muted small">({UNIT[role]})</span>
                <NumberSave
                  value={data.defaults[role]}
                  placeholder="No target"
                  label={`Default target for ${ROLE_LABEL[role]}`}
                  onSave={(target) => save({ role, target }, `Default for ${ROLE_LABEL[role].toLowerCase()}`)}
                />
              </label>
            ))}
          </div>

          {data.people.length === 0 ? (
            <p className="muted">No active agents or warehouse users yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Name</th><th>Role</th><th>Own target</th><th>Today</th></tr>
                </thead>
                <tbody>
                  {data.people.map((p) => {
                    const met = p.target && p.done >= p.target;
                    return (
                      <tr key={p.id}>
                        <td><strong>{p.name}</strong></td>
                        <td>{p.role === 'agent' ? 'Agent' : 'Warehouse'}</td>
                        <td>
                          <NumberSave
                            value={p.override}
                            placeholder={data.defaults[p.role] ? `Default (${data.defaults[p.role]})` : 'No target'}
                            label={`Own target for ${p.name}`}
                            onSave={(target) => save({ role: p.role, userId: p.id, target }, `Target for ${p.name}`)}
                          />
                        </td>
                        <td>
                          {p.target
                            ? <span className={`badge ${met ? 'ok' : 'warn'}`}>{p.done} / {p.target}{met ? ' ✓' : ''}</span>
                            : <span className="muted small">{p.done} done · no target</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
