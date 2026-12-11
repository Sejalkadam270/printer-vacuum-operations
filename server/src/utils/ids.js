import crypto from 'node:crypto';
import { nowStamp } from './dates.js';

// e.g. R-20261211-7K3F9Q
export function newId(prefix) {
  const ymd = nowStamp().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `${prefix}-${ymd}-${rand}`;
}

export { nowStamp };
