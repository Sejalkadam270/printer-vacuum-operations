import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthCard } from './Login.jsx';

// No emails: the request shows up on the admin's Users page, the admin gives the user a
// temporary password, and the user picks a new one at the next login.
export default function ForgotPassword() {
  const { user } = useAuth();
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      setDone((await api.forgotPassword(username)).message);
    } catch (err) {
      setError(err.body?.fields?.username || err.message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthCard title="Request sent" subtitle="Forgot password">
        <div className="alert success">{done}</div>
        <p className="muted small">Log in with the temporary password your admin gives you. You'll then choose a new password.</p>
        <Link className="btn primary" to="/login">Back to sign in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Forgot password" subtitle="Your admin will reset it and give you a temporary password." onSubmit={submit}>
      <label>
        Username
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" autoCapitalize="none" />
      </label>
      {error && <div className="alert error">{error}</div>}
      <button className="btn primary" disabled={busy || !username.trim()}>{busy ? 'Sending…' : 'Request password reset'}</button>
      <div className="auth-links">
        <Link to="/login">Back to sign in</Link>
      </div>
    </AuthCard>
  );
}
