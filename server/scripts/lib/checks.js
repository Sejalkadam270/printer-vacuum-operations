import { config } from '../../src/config/env.js';
import { zohoRequest } from '../../src/services/zoho/zohoClient.js';
import { listWorksheets } from '../../src/services/zoho/sheet.js';

// Quick read-only checks for each Zoho service. Return a short message, never secrets.

export async function checkCrm() {
  // Uses the fields API (scope ZohoCRM.settings.fields.READ), which the setup scopes include.
  const module = config.zoho.crm.module || 'Contacts';
  const res = await zohoRequest({
    method: 'GET',
    url: `${config.zoho.apiDomain}/crm/${config.zoho.crm.apiVersion}/settings/fields`,
    params: { module },
  });
  return `${res.data?.fields?.length ?? 0} fields readable in ${module}`;
}

export async function checkWorkDrive() {
  const res = await zohoRequest({
    method: 'GET',
    url: `${config.zoho.apiDomain}/workdrive/api/v1/users/me`,
    headers: { Accept: 'application/vnd.api+json' },
  });
  return `signed in as ${res.data?.data?.attributes?.display_name || 'user'}`;
}

export async function checkSheet() {
  if (!config.zoho.sheetResourceId) return 'skipped (ZOHO_SHEET_RESOURCE_ID not set)';
  const tabs = await listWorksheets();
  return `${tabs.length} tab(s): ${tabs.join(', ')}`;
}

export async function runCheck(label, fn) {
  try {
    console.log(`  ✓ ${label}: ${await fn()}`);
    return true;
  } catch (err) {
    console.log(`  ✗ ${label}: ${err.message}`);
    return false;
  }
}
