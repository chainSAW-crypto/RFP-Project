const { handoff, entra } = require('../config/env');

/**
 * Exposes the OneDrive folder links to the frontend at runtime rather than
 * baking them in as VITE_ vars, so the client can move a folder without a
 * rebuild. Contains no secrets — these are the same links a user would click
 * in their own OneDrive.
 *
 * The Entra block rides along for the same reason and is equally non-secret: a
 * SPA client ID is public by design and there is no client secret to leak. It
 * is reported as `configured` rather than assumed present, because both halves
 * are optional and the frontend degrades to the manual upload flow without them.
 */
async function getHandoffConfig(req, res, next) {
  try {
    res.json({
      inputFolderUrl: handoff.inputFolderUrl,
      outputFolderUrl: handoff.outputFolderUrl,
      inputFolderName: handoff.inputFolderName,
      minWaitMinutes: handoff.minWaitMinutes,
      entra: {
        configured: Boolean(entra.tenantId && entra.clientId),
        tenantId: entra.tenantId,
        clientId: entra.clientId
      }
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getHandoffConfig };
