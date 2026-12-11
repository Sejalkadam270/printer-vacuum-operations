// Uploads a small text file to ZOHO_WORKDRIVE_FOLDER_ID and creates an external link.
// Usage: npm run test:workdrive

import { uploadFile, createExternalLink } from '../src/services/zoho/workdrive.js';

try {
  const filename = `connection-test-${Date.now()}.txt`;
  const resourceId = await uploadFile({
    buffer: Buffer.from(`WorkDrive connection test at ${new Date().toISOString()}\n`),
    filename,
    contentType: 'text/plain',
  });
  console.log(`✓ Uploaded ${filename} (resource id ${resourceId})`);
  const link = await createExternalLink(resourceId, filename);
  console.log(`✓ External link: ${link}`);
  console.log('✓ WorkDrive OK. You can delete the test file from the folder.');
} catch (err) {
  console.error(`✗ WorkDrive: ${err.message}`);
  process.exit(1);
}
