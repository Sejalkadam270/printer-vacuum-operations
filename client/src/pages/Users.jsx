import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/format.js';

// Admins create agent and warehouse logins, deactivate / reactivate them and reset passwords.
// Admin logins are created on the server (npm run user:create) and can't be changed here.

const ROLE_LABELS = { admin: 'Admin', agent: 'Agent', warehouse: 'Warehouse' };
const EMPTY = { name: '', username: '', password: '', role: 'agent' };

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
    setBusy(true);
    try {
      const user = await api.createUser(form);
      setMessage({ tone: 'success', text: `${ROLE_LABELS[user.role]} login "${user.username}" created for ${user.name}. Share the username and password with them.` });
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
          </select>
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

function UserRow({ u, onChanged }) {
  const [resetting, setResetting] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const managed = u.role !== 'admin';

  const update = async (data, done) => {
    setBusy(true);
    setError('');
    setNote('');
    try {
      await api.updateUser(u.id, data);
      done?.();
      onChanged();
    } catch (err) {
      setError(err.body?.fields?.password || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <tr className={u.active ? '' : 'dim'}>
      <td><strong>{u.name}</strong></td>
      <td>{u.username}</td>
      <td>{ROLE_LABELS[u.role] || u.role}</td>
      <td>{u.active ? <span className="badge ok">Active</span> : <span className="badge">Inactive</span>}</td>
      <td className="small">{formatDateTime(u.createdAt)}</td>
      <td>
        {!managed ? (
          <span className="muted small">Managed on server</span>
        ) : resetting ? (
          <form className="inline-form" onSubmit={(e) => { e.preventDefault(); update({ password: newPassword }, () => { setResetting(false); setNewPassword(''); setNote('Password changed.'); }); }}>
            <input type="password" placeholder="New password (8+)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" autoFocus />
            <button className="btn primary small" disabled={busy || newPassword.length < 8}>Save</button>
            <button type="button" className="btn ghost small" onClick={() => { setResetting(false); setNewPassword(''); setError(''); }}>Cancel</button>
          </form>
        ) : (
          <div className="inline-form">
            <button className="btn ghost small" disabled={busy} onClick={() => setResetting(true)}>Reset password</button>
            <button
              className="btn ghost small"
              disabled={busy}
              onClick={() => (u.active
                ? window.confirm(`Deactivate ${u.name}? They will be logged out and can't log in until reactivated.`) && update({ active: false })
                : update({ active: true }))}
            >
              {u.active ? 'Deactivate' : 'Reactivate'}
            </button>
          </div>
        )}
        {error && <div className="field-error">{error}</div>}
        {note && <div className="small" style={{ color: 'var(--ok)' }}>{note}</div>}
      </td>
    </tr>
  );
}

export default function Users() {
  const { user, refreshUsers } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [role, setRole] = useState('');

  const load = () => api.listUsers().then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { if (user.role === 'admin') load(); }, [user.role]); // eslint-disable-line react-hooks/exhaustive-deps

  if (user.role !== 'admin') return <Navigate to="/" replace />;

  const changed = () => {
    load();
    refreshUsers();
  };
  const shown = (users || []).filter((u) => !role || u.role === role);
  const count = (r) => (users || []).filter((u) => u.role === r && u.active).length;

  return (
    <>
      <h1>Users</h1>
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
      {error && <div className="alert error">{error}</div>}
      {!users && !error && <p className="muted">Loading…</p>}
      {users && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Created</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {shown.map((u) => <UserRow key={u.id} u={u} onChanged={changed} />)}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
