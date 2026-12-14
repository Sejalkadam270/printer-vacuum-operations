const STYLES = {
  'Attended':          { bg: 'var(--ok-bg)',          color: 'var(--ok)',         dot: '#2E7D52' },
  'Unattended':        { bg: 'var(--warn-bg)',         color: 'var(--warn)',       dot: '#B07012' },
  'Sent to Warehouse': { bg: 'var(--periwinkle-bg)',   color: 'var(--info)',       dot: 'var(--periwinkle)' },
};

export default function StatusBadge({ status }) {
  const s = STYLES[status];
  if (!status) return <span className="muted">—</span>;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
      padding: '0.22rem 0.65rem',
      borderRadius: '999px',
      fontSize: '0.78rem', fontWeight: 600,
      background: s?.bg || 'var(--bg)',
      color: s?.color || 'var(--muted)',
      whiteSpace: 'nowrap',
    }}>
      {s && <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot, flexShrink: 0 }} />}
      {status}
    </span>
  );
}
