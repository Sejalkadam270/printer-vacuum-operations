import { config } from '../../config/env.js';
import { zohoRequest } from './zohoClient.js';

const crmBase = () => `${config.zoho.apiDomain}/crm/${config.zoho.crm.apiVersion}`;

function assertCrmConfigured() {
  const { module, fields } = config.zoho.crm;
  if (!module || !fields.awb) {
    throw new Error('Zoho CRM lookup not configured: set ZOHO_CRM_MODULE and ZOHO_CRM_FIELD_* in .env');
  }
}

// Reads a field that may be a plain value or a lookup object ({ name, id }).
function readField(record, apiName) {
  if (!apiName) return '';
  const v = record[apiName];
  if (v == null) return '';
  if (typeof v === 'object') return v.name ?? v.display_value ?? '';
  return String(v);
}

// Returns { customerName, customerPhone, productName, crmRecordId } or null.
export async function findByAwb(awb) {
  assertCrmConfigured();
  const { module, fields } = config.zoho.crm;
  const safe = String(awb).replace(/[(),\\]/g, '');
  const res = await zohoRequest({
    method: 'GET',
    url: `${crmBase()}/${module}/search`,
    params: { criteria: `(${fields.awb}:equals:${safe})` },
  });
  // Zoho returns 204 No Content when nothing matches.
  const record = res.status === 204 ? null : res.data?.data?.[0];
  if (!record) return null;
  return {
    crmRecordId: record.id,
    customerName: readField(record, fields.customerName),
    customerPhone: readField(record, fields.customerPhone),
    productName: readField(record, fields.productName),
  };
}

// Lists field API names of a module (used by the test script to fill .env).
export async function listFields(module) {
  const res = await zohoRequest({
    method: 'GET',
    url: `${crmBase()}/settings/fields`,
    params: { module },
  });
  return (res.data?.fields || []).map((f) => ({ apiName: f.api_name, label: f.field_label, type: f.data_type }));
}
