// Creates any missing tabs in the Zoho Sheet and writes their header rows.
// Safe to rerun: existing tabs are left alone.
// Usage: npm run sheet:init

import { listWorksheets, createWorksheet, setHeaderRow } from '../src/services/zoho/sheet.js';
import { HEADERS } from '../src/services/store/schema.js';

try {
  const existing = await listWorksheets();
  for (const [tab, headers] of Object.entries(HEADERS)) {
    if (existing.includes(tab)) {
      console.log(`  - ${tab}: already exists, skipped`);
      continue;
    }
    await createWorksheet(tab);
    await setHeaderRow(tab, headers);
    console.log(`  ✓ ${tab}: created with ${headers.length} columns`);
  }
  console.log('✓ Sheet ready');
} catch (err) {
  console.error(`✗ Sheet init: ${err.message}`);
  process.exit(1);
}
