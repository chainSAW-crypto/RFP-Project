const multer = require('multer');

/**
 * In-memory upload for the ad-hoc xlsx -> PDF converter. Kept separate from
 * upload.middleware.js (which writes to disk) because these files are converted
 * and streamed straight back — there's no reason to leave them in /uploads.
 */
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

module.exports = memoryUpload;
