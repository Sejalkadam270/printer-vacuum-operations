// Product types shown on the dashboard and product selection screen.
export const PRODUCT_TYPES = {
  printer: { key: 'printer', label: 'Printers' },
  vacuum: { key: 'vacuum', label: 'Vacuum Cleaners' },
};

// Handling statuses. "Completed" / "Pending" grouping is still to be confirmed
// by the business (open question 4); keep it in one place so it is easy to change.
export const STATUSES = ['Unattended', 'Attended', 'Sent to Warehouse'];
export const DEFAULT_STATUS = 'Unattended';
export const COMPLETED_STATUSES = ['Attended', 'Sent to Warehouse'];

// PLACEHOLDER issue categories: replace with the real lists (open question).
export const ISSUE_CATEGORIES = {
  printer: ['Not powering on', 'Paper jam', 'Print quality', 'Connectivity', 'Physical damage', 'Missing parts', 'Other'],
  vacuum: ['Not powering on', 'Weak suction', 'Battery / charging', 'Noise', 'Physical damage', 'Missing parts', 'Other'],
};

// AWB rule until the real courier formats are known: 6–25 letters/digits.
export const AWB_PATTERN = /^[A-Za-z0-9]{6,25}$/;

export const ROLES = ['admin', 'agent'];
