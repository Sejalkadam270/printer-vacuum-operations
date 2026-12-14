// Date range picker used by the admin pages: preset buttons plus a custom from/to range.

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function presetRange(preset) {
  const now = new Date();
  const today = ymd(now);
  if (preset === 'today') return { from: today, to: today };
  if (preset === '7d') return { from: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), to: today };
  if (preset === '30d') return { from: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), to: today };
  if (preset === 'month') return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  return {}; // all time
}

const DEFAULT_PRESETS = [
  ['today', 'Today'],
  ['7d', 'Last 7 days'],
  ['month', 'This month'],
  ['all', 'All time'],
  ['custom', 'Custom'],
];

export default function DateFilter({ preset, onPreset, custom, onCustom, presets = DEFAULT_PRESETS }) {
  return (
    <div className="date-filters">
      {presets.map(([key, label]) => (
        <button key={key} className={`btn small ${preset === key ? 'primary' : 'ghost'}`} onClick={() => onPreset(key)}>{label}</button>
      ))}
      {preset === 'custom' && (
        <>
          <input type="date" value={custom.from || ''} max={custom.to || undefined} onChange={(e) => onCustom({ ...custom, from: e.target.value })} />
          <span className="muted">to</span>
          <input type="date" value={custom.to || ''} min={custom.from || undefined} onChange={(e) => onCustom({ ...custom, to: e.target.value })} />
        </>
      )}
    </div>
  );
}
