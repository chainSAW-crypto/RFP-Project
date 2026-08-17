require('dotenv').config();
const path = require('path');

module.exports = {
  port: process.env.PORT || 5000,
  // Loopback by default: no route requires auth, so a public bind would put
  // every endpoint — including the deletes — on the open internet. Deployments
  // put a reverse proxy in front and talk to 127.0.0.1. Set HOST=0.0.0.0 only
  // when something else is enforcing access control.
  host: process.env.HOST || '127.0.0.1',
  // A single SQLite file — no database server to install or run. Relative paths
  // resolve against server/, so the default lands in server/data/app.db.
  sqlitePath:
    process.env.SQLITE_PATH === ':memory:'
      ? ':memory:'
      : path.resolve(__dirname, '..', '..', process.env.SQLITE_PATH || 'data/app.db'),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  // Empty until the Python AI service is deployed. aiClient.js checks this
  // and returns mock data when it's unset, so nothing else has to change later.
  aiServiceUrl: process.env.AI_SERVICE_URL || '',

  /**
   * The manual OneDrive handoff. These are DISPLAY-ONLY links the user clicks to
   * open OneDrive in their own signed-in browser session — the server never
   * authenticates against it, which is precisely why this works without the
   * tenant-wide Azure consent the client declined.
   *
   * Served to the client over GET /api/config/handoff rather than VITE_ vars so
   * that moving a folder doesn't require a frontend rebuild.
   */
  handoff: {
    inputFolderUrl: process.env.ONEDRIVE_INPUT_FOLDER_URL || '',
    outputFolderUrl: process.env.ONEDRIVE_OUTPUT_FOLDER_URL || '',
    inputFolderName: process.env.ONEDRIVE_INPUT_FOLDER_NAME || 'RFP Gen',
    minWaitMinutes: Number(process.env.HANDOFF_MIN_WAIT_MINUTES || 5)
  },

  /**
   * Entra ID app registration for the autonomous result fetch. The browser signs
   * the user in and reads the output folder *as them* — delegated permissions
   * only, so the app can never see a file the person couldn't already open
   * themselves. There is deliberately no client secret: a SPA is a public client
   * and uses auth-code + PKCE.
   *
   * Neither value is sensitive, which is why they can go over the same
   * unauthenticated /api/config endpoint as the folder links.
   *
   * Both empty -> the frontend hides sign-in entirely and the manual upload flow
   * is the only route. That is the supported fallback, not a broken state.
   */
  entra: {
    tenantId: process.env.ENTRA_TENANT_ID || process.env.AZURE_TENANT_ID || '',
    clientId: process.env.ENTRA_CLIENT_ID || process.env.AZURE_CLIENT_ID || ''
  }
};
