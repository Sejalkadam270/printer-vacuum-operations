import axios from 'axios';
import { getAccessToken, invalidateAccessToken } from './tokenManager.js';

// Axios wrapper that adds the Zoho auth header and, if Zoho rejects the token,
// refreshes once and retries the request.
export async function zohoRequest(options) {
  const send = async (token) =>
    axios({
      ...options,
      headers: { ...(options.headers || {}), Authorization: `Zoho-oauthtoken ${token}` },
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

  try {
    return await send(await getAccessToken());
  } catch (err) {
    if (!isAuthError(err)) throw wrapError(err);
    // A scope problem also returns 401, so refresh once and retry; if it still fails, show Zoho's reason.
    invalidateAccessToken();
    try {
      return await send(await getAccessToken({ force: true }));
    } catch (retryErr) {
      throw wrapError(retryErr);
    }
  }
}

function isAuthError(err) {
  const status = err.response?.status;
  const code = JSON.stringify(err.response?.data || '');
  if (/SCOPE_MISMATCH/i.test(code)) return false; // a new token won't fix a missing scope
  return status === 401 || /INVALID_OAUTH|INVALID_TOKEN|AUTHENTICATION_FAILURE/i.test(code);
}

function wrapError(err) {
  if (!err.response) return err;
  const e = new Error(
    `Zoho API ${err.response.status} on ${err.config?.method?.toUpperCase()} ${err.config?.url}: ${JSON.stringify(err.response.data)}`
  );
  e.status = 502;
  return e;
}
