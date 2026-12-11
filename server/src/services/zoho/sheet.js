import { config } from '../../config/env.js';
import { zohoRequest } from './zohoClient.js';

// Thin wrapper over the Zoho Sheet v2 "records" API. Row 1 of each worksheet is
// the header row; records are objects keyed by header names.
// NOTE: method names follow the Zoho Sheet API docs and are confirmed against
// the live account in Step 3 (connection tests).

async function call(method, params = {}) {
  const resourceId = config.zoho.sheetResourceId;
  if (!resourceId) throw new Error('ZOHO_SHEET_RESOURCE_ID is not set');
  const body = new URLSearchParams({ method });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) body.append(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  const res = await zohoRequest({
    method: 'POST',
    url: `${config.zoho.sheetApiUrl}/${resourceId}`,
    data: body,
  });
  if (res.data?.status && res.data.status !== 'success') {
    throw new Error(`Zoho Sheet ${method} failed: ${JSON.stringify(res.data)}`);
  }
  return res.data;
}

const quote = (v) => `"${String(v).replace(/"/g, '\\"')}"`;
export const criteriaEquals = (field, value) => `${quote(field)}=${quote(value)}`;

export async function listWorksheets() {
  const data = await call('worksheet.list');
  return (data.worksheet_names || []).map((w) => w.worksheet_name);
}

export async function createWorksheet(name) {
  return call('worksheet.insert', { worksheet_name: name });
}

export async function setHeaderRow(worksheetName, headers) {
  return call('worksheet.csvdata.set', {
    worksheet_name: worksheetName,
    row: '1',
    column: '1',
    data: headers.join(','),
  });
}

export async function fetchRecords(worksheetName, { criteria } = {}) {
  const data = await call('worksheet.records.fetch', { worksheet_name: worksheetName, criteria });
  return data.records || [];
}

export async function addRecords(worksheetName, records) {
  return call('worksheet.records.add', { worksheet_name: worksheetName, json_data: records });
}

export async function updateRecords(worksheetName, criteria, patch) {
  return call('worksheet.records.update', { worksheet_name: worksheetName, criteria, data: patch });
}

export async function deleteRecords(worksheetName, criteria) {
  return call('worksheet.records.delete', { worksheet_name: worksheetName, criteria, delete_rows: 'true' });
}
