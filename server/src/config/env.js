require('dotenv').config();

module.exports = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/rfp_proposal_automation',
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
  }
};
