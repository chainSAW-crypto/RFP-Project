const { buildPdfFromXlsxBuffer } = require('../services/xlsxToPdf.service');
const { safeFilename } = require('../utils/filename');

/**
 * Ad-hoc .xlsx -> PDF conversion for the upload wizard. The main path converts
 * automatically on upload; this covers "I have a different sheet to send".
 *
 * Any conversion caveat rides back on X-Conversion-Warning (exposed via the
 * cors() config in app.js) since the body itself is the binary PDF.
 */
async function xlsxToPdf(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: 'An .xlsx file is required' });

    if (/\.xls$/i.test(req.file.originalname)) {
      return res
        .status(400)
        .json({ message: "Legacy .xls isn't supported — re-save the file as .xlsx and try again" });
    }
    if (!/\.xlsx$/i.test(req.file.originalname)) {
      return res.status(400).json({ message: 'Only .xlsx spreadsheets can be converted to PDF' });
    }

    const { buffer, warning } = await buildPdfFromXlsxBuffer(req.file.buffer, {
      fileName: req.file.originalname
    });

    const name = `${safeFilename(req.file.originalname.replace(/\.xlsx$/i, ''))}.pdf`;
    if (warning) res.setHeader('X-Conversion-Warning', warning);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(buffer);
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ message: err.message });
    next(err);
  }
}

module.exports = { xlsxToPdf };
