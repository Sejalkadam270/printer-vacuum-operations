import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/format.js';

// Admins approve sign-ups, create agent, warehouse and admin logins, change roles, deactivate /
// reactivate them and reset forgotten passwords (temporary password, changed at next login).
// Other admins can be deactivated / reactivated / reset, but an admin's role can't be changed,
// you can't change your own login here, and the last active admin can't be deactivated.

const ROLE_LABELS = { admin: 'Admin', agent: 'Agent', warehouse: 'Warehouse' };
const STATUS_BADGES = {
  active: <span className="badge ok">Active</span>,
  pending: <span className="badge warn">Waiting for approval</span>,
  inactive: <span className="badge">Inactive</span>,
  rejected: <span className="badge error">Rejected</span>,
};
const EMPTY = { name: '', username: '', password: '', role: 'agent' };

function useAction(onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      const result = await fn();
      onDone?.();
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function TemporaryPassword({ value, name, onClose }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(value).then(() => setCopied(true)).catch(() => {});
  return (
    <div className="alert success">
      Temporary password for {name}: <span className="temp-password">{value}</span>{' '}
      <button type="button" className="btn ghost small" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      <div className="small">Give it to them directly (call, in person). It is shown only once. They'll choose a new password when they log in.</div>
      <div className="alert-actions"><button type="button" className="btn ghost small" onClick={onClose}>Done</button></div>
    </div>
  );
}

function PendingRow({ u, onChanged }) {
  const [role, setRole] = useState('agent');
  const { busy, error, run } = useAction(onChanged);
  return (
    <tr>
      <td><strong>{u.name}</strong></td>
      <td>{u.username}</td>
      <td className="small">{formatDateTime(u.createdAt)}</td>
      <td>
        <div className="inline-form">
          <select value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
            <option value="agent">Agent</option>
            <option value="warehouse">Warehouse</option>
          </select>
          <button className="btn primary small" disabled={busy} onClick={() => run(() => api.updateUser(u.id, { status: 'active', role }))}>
            Approve
          </button>
          <button
            className="btn ghost small"
            disabled={busy}
            onClick={() => window.confirm(`Reject the sign-up of ${u.name} (${u.username})?`) && run(() => api.updateUser(u.id, { status: 'rejected' }))}
          >
            Reject
          </button>
        </div>
        {error && <div className="field-error">{error}</div>}
      </td>
    </tr>
  );
}

function PendingApprovals({ users, onChanged }) {
  if (!users.length) return null;
  return (
    <div className="card pending-card">
      <h2>Waiting for approval ({users.length})</h2>
      <p className="muted small">These people signed up themselves. Choose their role and approve, or reject anyone you don't know.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Username</th><th>Signed up</th><th>Role &amp; decision</th></tr></thead>
          <tbody>{users.map((u) => <PendingRow key={u.id} u={u} onChanged={onChanged} />)}</tbody>
        </table>
      </div>
    </div>
  );
}

function CreateUserForm({ onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setErrors({});
    setMessage(null);
    if (form.role === 'admin' && !window.confirm(`Create an admin login for ${form.name || 'this person'}? Admins have full access, including managing all logins.`)) return;
    setBusy(true);
    try {
      const user = await api.createUser(form);
      const firstLogin = user.mustChangePassword ? ' They will choose their own password at the first login.' : '';
      setMessage({ tone: 'success', text: `${ROLE_LABELS[user.role]} login "${user.username}" created for ${user.name}. Share the username and password with them.${firstLogin}` });
      setForm(EMPTY);
      onCreated();
    } catch (err) {
      setErrors(err.body?.fields || {});
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" onSubmit={submit} autoComplete="off">
      <h2>Create login</h2>
      <div className="grid-2">
        <label>
          Role *
          <select value={form.role} onChange={set('role')}>
            <option value="agent">Agent</option>
            <option value="warehouse">Warehouse</option>
            <option value="admin">Admin</option>
          </select>
          {form.role === 'admin' && <span className="field-error">This person will have full access, including managing all logins.</span>}
        </label>
        <label>
          Full name *
          <input value={form.name} onChange={set('name')} placeholder="e.g. Ravi Kumar" />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </label>
        <label>
          Username *
          <input value={form.username} onChange={set('username')} placeholder="e.g. ravi.k" autoComplete="off" />
          {errors.username && <span className="field-error">{errors.username}</span>}
        </label>
        <label>
          Password * <span className="muted small">(at least 8 characters)</span>
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
          {errors.password && <span className="field-error">{errors.password}</span>}
        </label>
      </div>
      {message && <div className={`alert ${message.tone}`}>{message.text}</div>}
      <div className="actions">
        <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : `Create ${ROLE_LABELS[form.role].toLowerCase()} login`}</button>
      </div>
    </form>
  );
}

function UserRow({ u, me, onChanged, onTempPassword }) {
  const { busy, error, run } = useAction(onChanged);
  const managed = u.id !== me.id;
  const isAdmin = u.role === 'admin';

  const resetPassword = async () => {
    if (!window.confirm(`Reset the password of ${u.name}? Their current password stops working and they get a temporary one.`)) return;
    const result = await run(() => api.resetUserPassword(u.id));
    if (result) onTempPassword({ name: u.name, value: result.temporaryPassword });
  };

  return (
    <tr className={u.active ? '' : 'dim'}>
      <td><strong>{u.name}</strong></td>
      <td>{u.username}</td>
      <td>
        {managed && !isAdmin && u.status !== 'rejected' ? (
          <select value={u.role} disabled={busy} onChange={(e) => run(() => api.updateUser(u.id, { role: e.target.value }))}>
            <option value="agent">Agent</option>
            <option value="warehouse">Warehouse</option>
          </select>
        ) : (ROLE_LABELS[u.role] || u.role)}
      </td>
      <td>
        {STATUS_BADGES[u.status] || u.status}
        {u.resetRequestedAt && u.active && <div><span className="badge warn" title={formatDateTime(u.resetRequestedAt)}>Asked for password reset</span></div>}
        {u.mustChangePassword && u.active && <div className="muted small">Must choose a new password at next login</div>}
      </td>
      <td className="small">{formatDateTime(u.createdAt)}</td>
      <td>
        {!managed ? (
          <span className="muted small">You</span>
        ) : (
          <div className="inline-form">
            {u.status === 'active' && (
              <button className={`btn small ${u.resetRequestedAt ? 'primary' : 'ghost'}`} disabled={busy} onClick={resetPassword}>Reset password</button>
            )}
            {u.status === 'active' ? (
              <button
                className="btn ghost small"
                disabled={busy}
                onClick={() => window.confirm(`Deactivate ${isAdmin ? 'admin ' : ''}${u.name}? They will be logged out and can't log in until reactivated.`) && run(() => api.updateUser(u.id, { status: 'inactive' }))}
              >
                Deactivate
              </button>
            ) : (
              <button className="btn ghost small" disabled={busy} onClick={() => run(() => api.updateUser(u.id, { status: 'active' }))}>
                {u.status === 'rejected' ? 'Approve' : 'Reactivate'}
              </button>
            )}
          </div>
        )}
        {error && <div className="field-error">{error}</div>}
      </td>
    </tr>
  );
}

export default function Users() {
  const { user, refreshUsers } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [role, setRole] = useState('');
  const [tempPassword, setTempPassword] = useState(null);

  const load = () => api.listUsers().then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { if (user.role === 'admin') load(); }, [user.role]); // eslint-disable-line react-hooks/exhaustive-deps

  if (user.role !== 'admin') return <Navigate to="/" replace />;

  const changed = () => {
    load();
    refreshUsers();
  };
  const all = users || [];
  const pending = all.filter((u) => u.status === 'pending');
  const resetRequests = all.filter((u) => u.status === 'active' && u.resetRequestedAt);
  const shown = all.filter((u) => u.status !== 'pending' && (!role || u.role === role));
  const count = (r) => all.filter((u) => u.role === r && u.active).length;

  return (
    <>
      <h1>Users</h1>
      {error && <div className="alert error">{error}</div>}
      {!users && !error && <p className="muted">Loading…</p>}

      <PendingApprovals users={pending} onChanged={changed} />
      {resetRequests.length > 0 && (
        <div className="alert warn">
          Password reset requested by: {resetRequests.map((u) => `${u.name} (${u.username})`).join(', ')}.
          Check it's really them, then use <strong>Reset password</strong> in the list below.
        </div>
      )}
      {tempPassword && <TemporaryPassword {...tempPassword} onClose={() => setTempPassword(null)} />}

      <CreateUserForm onCreated={changed} />

      <div className="page-head">
        <h2>All logins</h2>
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          <option value="agent">Agents ({count('agent')} active)</option>
          <option value="warehouse">Warehouse ({count('warehouse')} active)</option>
          <option value="admin">Admins ({count('admin')} active)</option>
        </select>
      </div>
      {users && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Created</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {shown.map((u) => <UserRow key={u.id} u={u} me={user} onChanged={changed} onTempPassword={(t) => { setTempPassword(t); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />)}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
