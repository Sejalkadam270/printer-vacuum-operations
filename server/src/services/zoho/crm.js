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

// Returns { customerName, customerPhone, productName, serialNumber, crmRecordId } or null.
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
    // Records made by this app have no Customer Name link; their customer name is in Name.
    customerName: readField(record, fields.customerName) || readField(record, 'Name'),
    customerPhone: readField(record, fields.customerPhone),
    productName: readField(record, fields.productName),
    serialNumber: readField(record, fields.serialNumber),
  };
}

// Creates a new record in the CRM module for a customer that isn't there yet.
// Saved: Name (the module's required field = customer name), AWB, DT number, serial number and
// the Product (a lookup to the CRM Products module, matched by name).
// Returns the same details as findByAwb. Throws a 409 if the AWB is already in the CRM.
export async function createCustomer({ awb, customerName, customerPhone, serialNumber, productName }) {
  assertCrmConfigured();
  const { module, fields } = config.zoho.crm;
  if (await findByAwb(awb)) {
    const e = new Error(`AWB ${awb} is already in the CRM`);
    e.status = 409;
    throw e;
  }

  const safeName = String(productName).replace(/[(),\\]/g, '');
  const found = await zohoRequest({
    method: 'GET',
    url: `${crmBase()}/Products/search`,
    params: { criteria: `(Product_Name:equals:${safeName})` },
  });
  const product = found.status === 204 ? null : found.data?.data?.[0];
  if (!product) {
    const e = new Error(`Product "${productName}" was not found in the CRM Products list`);
    e.status = 400;
    throw e;
  }

  const record = { Name: customerName, [fields.awb]: awb, [fields.productName]: { id: product.id } };
  if (customerPhone) record[fields.customerPhone] = customerPhone;
  if (serialNumber) record[fields.serialNumber] = serialNumber;

  const res = await zohoRequest({ method: 'POST', url: `${crmBase()}/${module}`, data: { data: [record] } });
  const result = res.data?.data?.[0];
  if (result?.status !== 'success') throw new Error(`CRM did not save the customer: ${JSON.stringify(result || res.data)}`);
  return { crmRecordId: result.details?.id, customerName, customerPhone: customerPhone || '', productName, serialNumber: serialNumber || '' };
}

// Writes a video link onto the CRM record of an AWB. which: 'agent' -> Video_1_Link,
// 'warehouse' -> Video_2_Link. Only touches that one field. Returns true when saved.
export async function saveVideoLink(awb, which, url) {
  assertCrmConfigured();
  const { module, fields } = config.zoho.crm;
  const field = which === 'warehouse' ? fields.video2Link : fields.video1Link;
  const found = await findByAwb(awb);
  if (!found) throw new Error(`No CRM record found for AWB ${awb}`);
  const res = await zohoRequest({
    method: 'PUT',
    url: `${crmBase()}/${module}/${found.crmRecordId}`,
    data: { data: [{ [field]: url }] },
  });
  const result = res.data?.data?.[0];
  if (result?.status !== 'success') throw new Error(`CRM did not accept the link: ${JSON.stringify(result || res.data)}`);
  return true;
}

// Fills in the serial number on the CRM record of an AWB, only when the CRM has none yet
// (an existing serial number is never overwritten). Returns true when written.
export async function saveSerialNumber(awb, serialNumber) {
  assertCrmConfigured();
  const { module, fields } = config.zoho.crm;
  const found = await findByAwb(awb);
  if (!found || found.serialNumber) return false;
  const res = await zohoRequest({
    method: 'PUT',
    url: `${crmBase()}/${module}/${found.crmRecordId}`,
    data: { data: [{ [fields.serialNumber]: serialNumber }] },
  });
  const result = res.data?.data?.[0];
  if (result?.status !== 'success') throw new Error(`CRM did not accept the serial number: ${JSON.stringify(result || res.data)}`);
  return true;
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
