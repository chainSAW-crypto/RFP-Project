const axios = require('axios');
const { graph } = require('../config/env');

/**
 * App-only (client-credentials) token for Microsoft Graph. Cached in memory
 * and refreshed a minute before expiry so callers can just await
 * getAccessToken() without worrying about token lifetime.
 */
let cachedToken = null; // { accessToken, expiresAt }

async function getAccessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.accessToken;
  }

  const url = `https://login.microsoftonline.com/${graph.tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: graph.clientId,
    client_secret: graph.clientSecret,
    grant_type: 'client_credentials',
    scope: 'https://graph.microsoft.com/.default'
  });

  const { data } = await axios.post(url, body);
  cachedToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000
  };
  return cachedToken.accessToken;
}

module.exports = { getAccessToken };
