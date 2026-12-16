// Talks to the label print helper running on this PC (see /print-helper).
// The helper is optional: when it isn't running, the label card falls back to the browser print window.

const BASE = import.meta.env.VITE_PRINT_HELPER_URL || 'http://127.0.0.1:5055';

export class HelperUnreachable extends Error {}

async function call(method, path, body, timeoutMs = 15000) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new HelperUnreachable('The print helper is not running on this PC.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Print helper error (${res.status})`);
  return data;
}

export const printHelper = {
  status: () => call('GET', '/status', null, 2500),
  devices: () => call('GET', '/devices?ms=6000', null, 20000),
  connect: (address, name) => call('POST', '/connect', { address, name }, 30000),
  // data: { awb, customer, product, size: '50x50' | '50x30', copies? }
  print: (data) => call('POST', '/print', data, 60000),
  // One-time: label mode + measure the label gap (feeds a few labels).
  setup: () => call('POST', '/setup', {}, 60000),
};
