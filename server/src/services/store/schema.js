// Worksheet (tab) names and their header rows. The same shape is used by the
// mock store and the Zoho Sheet store, so switching DATA_SOURCE changes nothing else.

export const TABS = {
  reports: 'Reports',
  statusHistory: 'StatusHistory',
  assignments: 'Assignments',
  labelPrints: 'LabelPrints',
  users: 'Users',
};

export const HEADERS = {
  Reports: [
    'ReportID', 'CreatedAt', 'CreatedBy', 'ProductType', 'AWB',
    'CustomerName', 'CustomerPhone', 'ProductName', 'DetailsSource',
    'HandlingStatus', 'IssueFound', 'IssueCategory', 'IssueDescription',
    'AssignedAgent', 'AssignedAt', 'AssignedBy',
    'VideoURL', 'VideoFileID', 'VideoUploadedAt',
    'LastLabelPrintedBy', 'LastLabelPrintedAt', 'LabelPrintCount',
    'CompletedAt', 'UpdatedAt',
  ],
  StatusHistory: ['ReportID', 'AWB', 'FromStatus', 'ToStatus', 'ChangedBy', 'ChangedAt', 'Notes'],
  Assignments: ['ReportID', 'AgentID', 'AssignedBy', 'AssignedAt'],
  LabelPrints: ['ReportID', 'AWB', 'LabelSize', 'PrintedBy', 'PrintedAt'],
  Users: ['UserID', 'Name', 'Username', 'PasswordHash', 'Role', 'Active', 'CreatedAt'],
};

// Fill every header with '' so rows always have the full column set.
export function normalizeRow(tab, row) {
  const out = {};
  for (const h of HEADERS[tab]) out[h] = row[h] == null ? '' : String(row[h]);
  return out;
}
