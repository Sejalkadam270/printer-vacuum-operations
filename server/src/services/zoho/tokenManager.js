import axios from 'axios';
import { config } from '../../config/env.js';

// Keeps one Zoho access token in memory and renews it from the refresh token.
// - renews ~5 minutes before expiry
// - concurrent callers share a single in-flight refresh (Zoho rate-limits token generation)

const REFRESH_MARGIN_MS = 5 * 60 * 1000;

let accessToken = null;
let expiresAt = 0;
let inFlight = null;

async function requestNewToken() {
  const { accountsUrl, clientId, clientSecret, refreshToken } = config.zoho;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Zoho is not configured: set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET and run npm run zoho:setup');
  }
  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });
  const { data } = await axios.post(`${accountsUrl}/oauth/v2/token`, params);
  if (!data.access_token) {
    throw new Error(`Zoho token refresh failed: ${data.error || 'no access_token in response'}`);
  }
  accessToken = data.access_token;
  expiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;
  return accessToken;
}

export async function getAccessToken({ force = false } = {}) {
  if (!force && accessToken && Date.now() < expiresAt - REFRESH_MARGIN_MS) {
    return accessToken;
  }
  if (!inFlight) {
    inFlight = requestNewToken().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

export function invalidateAccessToken() {
  accessToken = null;
  expiresAt = 0;
}
