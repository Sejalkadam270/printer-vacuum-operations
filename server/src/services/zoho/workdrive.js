import FormData from 'form-data';
import { config } from '../../config/env.js';
import { zohoRequest } from './zohoClient.js';

// NOTE: endpoint shapes follow the WorkDrive v1 API docs; they are confirmed
// against the live account in Step 3 (connection tests).

const wdBase = () => `${config.zoho.apiDomain}/workdrive/api/v1`;
const JSON_API = { Accept: 'application/vnd.api+json', 'Content-Type': 'application/vnd.api+json' };

export async function createFolder(name, parentId = config.zoho.workdriveFolderId) {
  const res = await zohoRequest({
    method: 'POST',
    url: `${wdBase()}/files`,
    headers: JSON_API,
    data: { data: { attributes: { name, parent_id: parentId }, type: 'files' } },
  });
  return res.data?.data?.id;
}

// Uploads a buffer and returns the new file's resource id.
export async function uploadFile({ buffer, filename, parentId = config.zoho.workdriveFolderId, contentType }) {
  if (!parentId) throw new Error('ZOHO_WORKDRIVE_FOLDER_ID is not set');
  const form = new FormData();
  form.append('content', buffer, { filename, contentType: contentType || 'application/octet-stream' });
  const res = await zohoRequest({
    method: 'POST',
    url: `${wdBase()}/upload`,
    params: { parent_id: parentId, filename, 'override-name-exist': 'true' },
    headers: form.getHeaders(),
    data: form,
  });
  const item = res.data?.data?.[0]?.attributes;
  return item?.resource_id || item?.['resource_id'];
}

// Creates an external (public) view-only share link and returns its URL.
export async function createExternalLink(resourceId, linkName) {
  const res = await zohoRequest({
    method: 'POST',
    url: `${wdBase()}/links`,
    headers: JSON_API,
    data: {
      data: {
        type: 'links',
        attributes: {
          resource_id: resourceId,
          link_name: linkName,
          request_user_data: false,
          allow_download: true,
          role_id: '34', // 34 = view only
        },
      },
    },
  });
  return res.data?.data?.attributes?.link;
}
