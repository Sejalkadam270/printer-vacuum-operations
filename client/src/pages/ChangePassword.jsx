import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthCard } from './Login.jsx';

const EMPTY = { current: '', next: '', confirm: '' };

function PasswordFields({ form, set, errors, forced }) {
  return (
    <>
      <label>
        {forced ? 'Temporary password (from your admin)' : 'Current password'}
        <input type="password" value={form.current} onChange={set('current')} autoComplete="current-password" autoFocus />
        {errors.currentPassword && <span className="field-error">{errors.currentPassword}</span>}
      </label>
      <label>
        New password <span className="muted small">(at least 8 characters)</span>
        <input type="password" value={form.next} onChange={set('next')} autoComplete="new-password" />
        {errors.newPassword && <span className="field-error">{errors.newPassword}</span>}
      </label>
      <label>
        Confirm new password
        <input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
        {errors.confirm && <span className="field-error">{errors.confirm}</span>}
      </label>
    </>
  );
}

// forced   = shown on its own after an admin password reset (nothing else works until it's done).
// embedded = rendered inside a parent card (Settings page); no outer card or h1.
export default function ChangePassword({ forced = false, embedded = false }) {
  const { user, changePassword, logout } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setDone(false);
    if (form.next !== form.confirm) {
      setErrors({ confirm: "Passwords don't match" });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await changePassword(form.current, form.next);
      setForm(EMPTY);
      setDone(true);
    } catch (err) {
      setErrors(err.body?.fields || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const message = error && !Object.keys(errors).length && <div className="alert error">{error}</div>;

  if (forced) {
    return (
      <AuthCard title="Choose a new password" subtitle={`Hi ${user.name}, your password was reset by an admin. Please choose your own password to continue.`} onSubmit={submit}>
        <PasswordFields form={form} set={set} errors={errors} forced />
        {message}
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        <div className="auth-links">
          <button type="button" className="link-button" onClick={logout}>Log out</button>
        </div>
      </AuthCard>
    );
  }

  if (embedded) {
    return (
      <form onSubmit={submit} noValidate>
        <PasswordFields form={form} set={set} errors={errors} />
        {message}
        {done && <div className="alert success">Password changed. Use the new password next time you log in.</div>}
        <div className="actions">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
    );
  }

  return (
    <>
      <h1>Change password</h1>
      <form className="card narrow-card" onSubmit={submit} noValidate>
        <PasswordFields form={form} set={set} errors={errors} />
        {message}
        {done && <div className="alert success">Password changed. Use the new password next time you log in.</div>}
        <div className="actions">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
    </>
  );
}
