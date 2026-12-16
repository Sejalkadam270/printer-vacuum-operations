import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

// Whether the server offers sign up / forgot password (needs the Supabase login setup).
export function useSelfService() {
  const [selfService, setSelfService] = useState(false);
  useEffect(() => {
    api.authOptions().then((o) => setSelfService(!!o.selfService)).catch(() => {});
  }, []);
  return selfService;
}

export function AuthCard({ title, subtitle, children, onSubmit }) {
  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={onSubmit} noValidate>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
      </form>
    </div>
  );
}

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const selfService = useSelfService();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Back to the page the person was trying to open (e.g. a scanned label), else the home page.
  const from = location.state?.from;
  if (user) return <Navigate to={from ? `${from.pathname}${from.search || ''}${from.hash || ''}` : '/'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Service Operations" subtitle="Printers & Vacuum Cleaners" onSubmit={submit}>
      <label>
        Username
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" autoCapitalize="none" />
      </label>
      <label>
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </label>
      {error && <div className="alert error">{error}</div>}
      <button className="btn primary" disabled={busy || !username || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      {selfService && (
        <div className="auth-links">
          <Link to="/forgot-password">Forgot password?</Link>
          <Link to="/signup">Create account</Link>
        </div>
      )}
    </AuthCard>
  );
}
