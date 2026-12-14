import ChangePassword from './ChangePassword.jsx';

export default function Settings() {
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
    </>
  );
}
