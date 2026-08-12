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
  // OneDrive/Power Automate pipeline. oneDrive.service.js checks isGraphConfigured
  // and processRfp.job.js falls back to the aiClient mock when it's false, same
  // pattern as aiServiceUrl above.
  graph: {
    tenantId: process.env.AZURE_TENANT_ID || '',
    clientId: process.env.AZURE_CLIENT_ID || '',
    clientSecret: process.env.AZURE_CLIENT_SECRET || '',
    inputFolderLink: process.env.ONEDRIVE_INPUT_FOLDER_LINK || '',
    outputFolderLink: process.env.ONEDRIVE_OUTPUT_FOLDER_LINK || ''
  }
};
