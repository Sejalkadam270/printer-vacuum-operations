// Small in-memory attempt counter (per server instance): after `max` attempts within
// `windowMs`, check() refuses until the window ends. Good enough to slow down password
// guessing and request spam for a small team.
export function createLimiter({ max, windowMs }) {
  const hits = new Map(); // key -> { count, resetAt }

  const purge = (now) => {
    if (hits.size < 5000) return;
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  };

  return {
    // { ok: true } or { ok: false, minutes } (minutes until it's allowed again)
    check(key) {
      const e = hits.get(key);
      const now = Date.now();
      if (!e || e.resetAt <= now || e.count < max) return { ok: true };
      return { ok: false, minutes: Math.max(1, Math.ceil((e.resetAt - now) / 60000)) };
    },
    hit(key) {
      const now = Date.now();
      purge(now);
      const e = hits.get(key);
      if (!e || e.resetAt <= now) hits.set(key, { count: 1, resetAt: now + windowMs });
      else e.count += 1;
    },
    clear(key) {
      hits.delete(key);
    },
  };
}

// Client IP (Vercel sets x-real-ip; locally it's the socket address).
export const clientIp = (req) => String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown');
