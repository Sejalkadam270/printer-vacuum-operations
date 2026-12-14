import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthCard } from './Login.jsx';

// Anyone can sign up; the account stays "pending" until an admin approves it and picks the role.
const EMPTY = { name: '', username: '', password: '', confirm: '' };

export default function Signup() {
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setErrors({ confirm: "Passwords don't match" });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const { message } = await api.signup({ name: form.name, username: form.username, password: form.password });
      setDone(message);
      setForm(EMPTY);
    } catch (err) {
      setErrors(err.body?.fields || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthCard title="Account created" subtitle="Waiting for approval">
        <div className="alert success">{done}</div>
        <Link className="btn primary" to="/login">Back to sign in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Create account" subtitle="An admin approves new accounts before they can be used." onSubmit={submit}>
      <label>
        Full name
        <input value={form.name} onChange={set('name')} autoFocus autoComplete="name" />
        {errors.name && <span className="field-error">{errors.name}</span>}
      </label>
      <label>
        Username <span className="muted small">(letters, digits, . _ -)</span>
        <input value={form.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" />
        {errors.username && <span className="field-error">{errors.username}</span>}
      </label>
      <label>
        Password <span className="muted small">(at least 8 characters)</span>
        <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
        {errors.password && <span className="field-error">{errors.password}</span>}
      </label>
      <label>
        Confirm password
        <input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
        {errors.confirm && <span className="field-error">{errors.confirm}</span>}
      </label>
      {error && !Object.keys(errors).length && <div className="alert error">{error}</div>}
      <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      <div className="auth-links">
        <span className="muted small">Already have an account?</span>
        <Link to="/login">Sign in</Link>
      </div>
    </AuthCard>
  );
}
