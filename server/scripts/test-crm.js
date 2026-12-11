// Usage:
//   npm run test:crm                       -> list modules
//   npm run test:crm -- fields Deals       -> list field API names of a module
//   npm run test:crm -- awb AWB123456      -> look up an AWB using the .env field mapping

import { config } from '../src/config/env.js';
import { zohoRequest } from '../src/services/zoho/zohoClient.js';
import { findByAwb, listFields } from '../src/services/zoho/crm.js';

const [cmd, arg] = process.argv.slice(2);

try {
  if (cmd === 'fields') {
    const fields = await listFields(arg);
    console.table(fields);
  } else if (cmd === 'awb') {
    const found = await findByAwb(arg);
    console.log(found ? found : `No ${config.zoho.crm.module} record found for AWB ${arg}`);
  } else {
    const res = await zohoRequest({ method: 'GET', url: `${config.zoho.apiDomain}/crm/${config.zoho.crm.apiVersion}/settings/modules` });
    console.table((res.data?.modules || []).filter((m) => m.api_supported).map((m) => ({ apiName: m.api_name, label: m.plural_label })));
  }
  console.log('✓ CRM OK');
} catch (err) {
  console.error(`✗ CRM: ${err.message}`);
  process.exit(1);
}
