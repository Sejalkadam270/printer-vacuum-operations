const CLASS = {
  Attended: 'ok',
  Unattended: 'warn',
  'Sent to Warehouse': 'info',
};

export default function StatusBadge({ status }) {
  return <span className={`badge ${CLASS[status] || ''}`}>{status || '—'}</span>;
}
