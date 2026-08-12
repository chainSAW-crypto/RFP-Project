const { handoff } = require('../config/env');

/**
 * Exposes the OneDrive folder links to the frontend at runtime rather than
 * baking them in as VITE_ vars, so the client can move a folder without a
 * rebuild. Contains no secrets — these are the same links a user would click
 * in their own OneDrive.
 */
async function getHandoffConfig(req, res, next) {
  try {
    res.json({
      inputFolderUrl: handoff.inputFolderUrl,
      outputFolderUrl: handoff.outputFolderUrl,
      inputFolderName: handoff.inputFolderName,
      minWaitMinutes: handoff.minWaitMinutes
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getHandoffConfig };
