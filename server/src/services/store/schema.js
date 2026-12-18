// Worksheet (tab) names and their header rows. The same shape is used by the
// mock store and the Zoho Sheet store, so switching DATA_SOURCE changes nothing else.

export const TABS = {
  reports: 'Reports',
  statusHistory: 'StatusHistory',
  assignments: 'Assignments',
  labelPrints: 'LabelPrints',
  users: 'Users',
  warehouseChecks: 'WarehouseChecks',
  checkHistory: 'CheckHistoryWarehouse',
  dailyTargets: 'DailyTargets',
};

export const HEADERS = {
  Reports: [
    'ReportID', 'CreatedAt', 'CreatedBy', 'ProductType', 'AWB',
    'CustomerName', 'CustomerPhone', 'ProductName', 'DetailsSource',
    'HandlingStatus', 'IssueFound', 'IssueCategory', 'IssueDescription',
    'AssignedAgent', 'AssignedAt', 'AssignedBy',
    'VideoURL', 'VideoFileID', 'VideoUploadedAt',
    'LastLabelPrintedBy', 'LastLabelPrintedAt', 'LabelPrintCount',
    'CompletedAt', 'UpdatedAt', 'SerialNumber',
    // Display only, so the Sheet shows who the agent is. The app itself always uses AssignedAgent (the ID).
    'AssignedAgentName',
  ],
  StatusHistory: ['ReportID', 'AWB', 'FromStatus', 'ToStatus', 'ChangedBy', 'ChangedAt', 'Notes'],
  Assignments: ['ReportID', 'AgentID', 'AssignedBy', 'AssignedAt'],
  LabelPrints: ['ReportID', 'AWB', 'LabelSize', 'PrintedBy', 'PrintedAt'],
  Users: ['UserID', 'Name', 'Username', 'PasswordHash', 'Role', 'Active', 'CreatedAt'],
  // One row per report: the warehouse's verdict on the agent's issue, plus its own video.
  WarehouseChecks: [
    'ReportID', 'AWB', 'IssueValid', 'ActualCategory', 'CustomIssue', 'Remarks',
    'VideoURL', 'VideoFileID', 'VideoUploadedAt', 'CheckedBy', 'CheckedAt', 'UpdatedAt',
  ],
  // One row per change of a warehouse verdict: what it was, what it became, who, when, why.
  // The first verdict is a row too, with FromValid empty (the daily target counts those).
  CheckHistoryWarehouse: [
    'ReportID', 'AWB', 'FromValid', 'ToValid', 'FromCategory', 'ToCategory', 'Reason', 'ChangedBy', 'ChangedAt',
  ],
  // Daily targets set by an admin. Key: "default:agent", "default:warehouse" or "user:<UserID>".
  DailyTargets: ['Key', 'Role', 'UserID', 'DailyTarget', 'UpdatedBy', 'UpdatedAt'],
};

// Fill every header with '' so rows always have the full column set.
export function normalizeRow(tab, row) {
  const out = {};
  for (const h of HEADERS[tab]) out[h] = row[h] == null ? '' : String(row[h]);
  return out;
}
