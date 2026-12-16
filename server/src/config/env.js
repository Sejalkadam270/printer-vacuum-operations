import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..', '..');
export const ENV_PATH = path.join(SERVER_ROOT, '.env');

dotenv.config({ path: ENV_PATH });

const env = process.env;

export const config = {
  port: Number(env.PORT || 4000),
  jwtSecret: env.JWT_SECRET || 'dev-only-secret',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '12h',
  clientOrigin: env.CLIENT_ORIGIN || 'http://localhost:5173',
  dataSource: (env.DATA_SOURCE || 'mock').toLowerCase(),
  // Where AWB details come from. Defaults to DATA_SOURCE; set LOOKUP_SOURCE=zoho to use
  // real Zoho CRM while reports are still saved to sample data.
  lookupSource: (env.LOOKUP_SOURCE || env.DATA_SOURCE || 'mock').toLowerCase(),

  // Logins (sign up, approval, passwords). When both are set, users live in Supabase;
  // otherwise the old Users tab of the current data store is used (sample-data / dev mode).
  supabase: {
    url: (env.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
    secretKey: (env.SUPABASE_SECRET_KEY || '').trim(),
  },

  zoho: {
    accountsUrl: env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in',
    apiDomain: env.ZOHO_API_DOMAIN || 'https://www.zohoapis.in',
    sheetApiUrl: env.ZOHO_SHEET_API_URL || 'https://sheet.zoho.in/api/v2',
    clientId: env.ZOHO_CLIENT_ID || '',
    clientSecret: env.ZOHO_CLIENT_SECRET || '',
    refreshToken: env.ZOHO_REFRESH_TOKEN || '',
    crm: {
      apiVersion: env.ZOHO_CRM_API_VERSION || 'v7',
      module: env.ZOHO_CRM_MODULE || '',
      fields: {
        awb: env.ZOHO_CRM_FIELD_AWB || '',
        customerName: env.ZOHO_CRM_FIELD_CUSTOMER_NAME || '',
        customerPhone: env.ZOHO_CRM_FIELD_CUSTOMER_PHONE || '',
        productName: env.ZOHO_CRM_FIELD_PRODUCT_NAME || '',
        serialNumber: env.ZOHO_CRM_FIELD_SERIAL_NUMBER || 'Serial_Number',
        // Where the WorkDrive video links are written back (agent video / warehouse video).
        video1Link: env.ZOHO_CRM_FIELD_VIDEO_1_LINK || 'Video_1_Link',
        video2Link: env.ZOHO_CRM_FIELD_VIDEO_2_LINK || 'Video_2_Link',
        // The agent's issue report is written back to these fields.
        issueFound: env.ZOHO_CRM_FIELD_ISSUE_FOUND || 'Issue_Found',
        issueCategory: env.ZOHO_CRM_FIELD_ISSUE_CATEGORY || 'Product_Issue',
        issueDescription: env.ZOHO_CRM_FIELD_ISSUE_DESCRIPTION || 'Issue_Description',
        issueHandledBy: env.ZOHO_CRM_FIELD_ISSUE_HANDLED_BY || 'Issue_adde_by', // lookup to the CRM "Agents" module
      },
    },
    workdriveFolderId: env.ZOHO_WORKDRIVE_FOLDER_ID || '',
    // Warehouse check videos (Webapp_warehouse_issue_video). Empty = agents' folder.
    workdriveWarehouseFolderId: env.ZOHO_WORKDRIVE_WAREHOUSE_FOLDER_ID || '',
    sheetResourceId: env.ZOHO_SHEET_RESOURCE_ID || '',
  },
};

if (config.jwtSecret === 'dev-only-secret' && env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be set in production');
}
