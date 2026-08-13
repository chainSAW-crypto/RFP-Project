const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

/**
 * Local-disk storage for now (multer writes into /server/uploads via
 * middleware/upload.middleware.js). Swap this module for an S3/Blob
 * implementation later without touching controllers.
 */
function toPublicPath(file) {
  if (!file) return '';
  return `/uploads/${path.basename(file.path)}`;
}

/**
 * Deletes a file previously returned by toPublicPath. Best-effort: a leftover
 * file on disk is a nuisance, but failing a delete because of one would be
 * worse. Only the basename is honoured, so a stored path can never reach
 * outside the uploads directory.
 */
function removePublicPath(publicPath) {
  if (!publicPath) return false;
  const target = path.join(UPLOAD_DIR, path.basename(publicPath));
  try {
    fs.unlinkSync(target);
    return true;
  } catch {
    return false;
  }
}

module.exports = { toPublicPath, removePublicPath, UPLOAD_DIR };
