import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

// "Today's target: 12 / 20" for the logged-in agent or warehouse user. Hidden when no target is set.
const WHAT = { agent: 'products sent to warehouse', warehouse: 'first checks' };

export default function TargetCard() {
  const [t, setT] = useState(null);
  useEffect(() => {
    api.myTarget().then(setT).catch(() => setT(null));
  }, []);
  if (!t?.target) return null;

  const met = t.done >= t.target;
  const pct = Math.min(100, Math.round((t.done / t.target) * 100));
  return (
    <section className={`card target-card${met ? ' met' : ''}`}>
      <div className="target-head">
        <h2>Today's target</h2>
        <span className="target-count"><strong>{t.done}</strong> / {t.target}</span>
      </div>
      <div className="target-track" role="progressbar" aria-valuemin={0} aria-valuemax={t.target} aria-valuenow={t.done}>
        <span className="target-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small">
        {met
          ? `Target met: ${t.done} ${WHAT[t.role]} today. Well done!`
          : `${t.target - t.done} more ${WHAT[t.role]} to reach today's target.`}
      </p>
    </section>
  );
}
