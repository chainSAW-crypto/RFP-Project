const multer = require('multer');
const path = require('path');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '..', '..', 'uploads')),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});

const ALLOWED = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel'
]);

// Windows/Chrome routinely send .xlsx as application/octet-stream or
// x-zip-compressed (it is a zip underneath), so the mimetype alone rejects
// perfectly valid files — fall back to the extension.
const ALLOWED_EXT = new Set(['.pdf', '.doc', '.docx', '.xlsx']);

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.xls') {
      return cb(new Error("Legacy .xls isn't supported — re-save the file as .xlsx and try again"));
    }
    if (!ALLOWED.has(file.mimetype) && !ALLOWED_EXT.has(ext)) {
      return cb(new Error('Only PDF, Word, or Excel (.xlsx) documents are allowed'));
    }
    cb(null, true);
  }
});

module.exports = upload;
