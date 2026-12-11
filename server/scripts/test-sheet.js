// Lists the sheet's tabs and the number of rows in each known tab.
// Usage: npm run test:sheet

import { listWorksheets, fetchRecords } from '../src/services/zoho/sheet.js';
import { HEADERS } from '../src/services/store/schema.js';

try {
  const tabs = await listWorksheets();
  console.log(`✓ Tabs: ${tabs.join(', ') || '(none)'}`);
  for (const tab of Object.keys(HEADERS)) {
    if (!tabs.includes(tab)) {
      console.log(`  - ${tab}: missing (run npm run sheet:init)`);
      continue;
    }
    const rows = await fetchRecords(tab);
    console.log(`  - ${tab}: ${rows.length} row(s)`);
  }
  console.log('✓ Sheet OK');
} catch (err) {
  console.error(`✗ Sheet: ${err.message}`);
  process.exit(1);
}
