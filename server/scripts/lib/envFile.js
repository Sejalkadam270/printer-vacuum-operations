import fs from 'node:fs';
import { ENV_PATH } from '../../src/config/env.js';

// Sets KEY=value in server/.env (adds the line if missing). Values are never printed.
export function setEnvValue(key, value) {
  const text = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  const next = re.test(text) ? text.replace(re, line) : `${text.replace(/\s*$/, '')}\n${line}\n`;
  fs.writeFileSync(ENV_PATH, next);
  process.env[key] = value;
}
