const path = require('path');

/**
 * Local-disk storage for now (multer writes into /server/uploads via
 * middleware/upload.middleware.js). Swap this module for an S3/Blob
 * implementation later without touching controllers.
 */
function toPublicPath(file) {
  if (!file) return '';
  return `/uploads/${path.basename(file.path)}`;
}

module.exports = { toPublicPath };
