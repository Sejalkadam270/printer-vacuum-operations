import { config } from '../config/env.js';
import * as crm from './zoho/crm.js';

// Sample "CRM" records used while DATA_SOURCE=mock. Try these AWBs in the app.
const MOCK_CRM = {
  AWB900000001: { customerName: 'Karan Singh', customerPhone: '9800000001', productName: 'LaserJet Pro' },
  AWB900000002: { customerName: 'Divya Nair', customerPhone: '9800000002', productName: 'InkTank' },
  AWB900000003: { customerName: 'Arjun Patel', customerPhone: '9800000003', productName: 'RoboClean' },
  AWB900000004: { customerName: 'Fatima Khan', customerPhone: '9800000004', productName: 'PowerVac' },
};

// Adds a customer that is not in the CRM yet (the mock list while testing without Zoho).
export async function addCustomer(input) {
  if (config.lookupSource === 'zoho') return { ...(await crm.createCustomer(input)), source: 'crm' };
  const key = String(input.awb).toUpperCase();
  if (MOCK_CRM[key]) {
    const e = new Error(`AWB ${key} is already in the CRM`);
    e.status = 409;
    throw e;
  }
  MOCK_CRM[key] = { customerName: input.customerName, customerPhone: input.customerPhone, productName: input.productName, serialNumber: input.serialNumber };
  return { ...MOCK_CRM[key], source: 'crm' };
}

// Returns customer/product details for an AWB, or null if not found.
export async function lookupAwb(awb) {
  if (config.lookupSource === 'zoho') {
    const found = await crm.findByAwb(awb);
    return found ? { ...found, source: 'crm' } : null;
  }
  const hit = MOCK_CRM[String(awb).toUpperCase()];
  return hit ? { ...hit, source: 'crm' } : null;
}
