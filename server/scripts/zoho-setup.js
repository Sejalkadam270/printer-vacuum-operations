// One-time Zoho setup.
// 1. Put ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET in server/.env
// 2. Generate a grant code (Self Client, 10 min) and paste it as ZOHO_GRANT_CODE in server/.env
// 3. Run: npm run zoho:setup
// The refresh token is written to .env and never printed.

import axios from 'axios';
import { config } from '../src/config/env.js';
import { setEnvValue } from './lib/envFile.js';
import { checkCrm, checkWorkDrive, checkSheet, runCheck } from './lib/checks.js';

const grantCode = (process.env.ZOHO_GRANT_CODE || '').trim();
const { accountsUrl, clientId, clientSecret } = config.zoho;

if (!clientId || !clientSecret) {
  console.error('✗ Set ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET in server/.env first.');
  process.exit(1);
}

if (grantCode) {
  console.log('Exchanging grant code for a refresh token…');
  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    code: grantCode,
  });
  let data;
  try {
    ({ data } = await axios.post(`${accountsUrl}/oauth/v2/token`, params));
  } catch (err) {
    data = err.response?.data || { error: err.message };
  }
  if (!data.refresh_token) {
    console.error(`✗ Zoho did not return a refresh token (${data.error || 'unknown error'}).`);
    console.error('  The grant code may have expired or been used already. Generate a new one and retry.');
    process.exit(1);
  }
  setEnvValue('ZOHO_REFRESH_TOKEN', data.refresh_token);
  setEnvValue('ZOHO_GRANT_CODE', '');
  config.zoho.refreshToken = data.refresh_token;
  if (data.api_domain && data.api_domain !== config.zoho.apiDomain) {
    console.log(`  Note: Zoho reports API domain ${data.api_domain}; update ZOHO_API_DOMAIN if it differs.`);
  }
  console.log('✓ Refresh token saved to server/.env (grant code cleared).');
} else if (!config.zoho.refreshToken) {
  console.error('✗ No ZOHO_GRANT_CODE and no ZOHO_REFRESH_TOKEN in server/.env. Paste a fresh grant code and rerun.');
  process.exit(1);
} else {
  console.log('Refresh token already present; running connection checks only.');
}

console.log('Checking connections…');
const results = [
  await runCheck('CRM', checkCrm),
  await runCheck('WorkDrive', checkWorkDrive),
  await runCheck('Sheet', checkSheet),
];
process.exit(results.every(Boolean) ? 0 : 1);
