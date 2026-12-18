import ChangePassword from './ChangePassword.jsx';
import TargetSettings from '../components/TargetSettings.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Settings() {
  const { user } = useAuth();
  return (
    <>
      <h1>Settings</h1>

      <div style={{ maxWidth: 480 }}>
        <div className="card">
          <h2>🔑 Change password</h2>
          <p className="muted small" style={{ marginBottom: '1rem' }}>Enter your current password then choose a new one.</p>
          <ChangePassword embedded />
        </div>
      </div>

      {/* Admins set the daily targets for agents and warehouse users. */}
      {user.role === 'admin' && <TargetSettings />}
    </>
  );
}
