const fs = require('fs');
const path = require('path');
const Proposal = require('../models/Proposal');
const fileStorage = require('../services/fileStorage.service');
const { buildPdfFromXlsxBuffer } = require('../services/xlsxToPdf.service');

/**
 * Creates a proposal from an uploaded RFP and parks it in 'awaiting_handoff'.
 *
 * Nothing is processed server-side any more: the client declined tenant-wide
 * Azure consent, so the user performs the OneDrive round trip themselves and
 * pastes the flow's result JSON back via POST /api/proposals/:id/import.
 *
 * The one thing we do up front is convert .xlsx uploads to PDF — the client's
 * flow only triggers on PDF creation, so an .xlsx would simply never run.
 */
async function uploadRfp(req, res, next) {
  try {
    const { org, title, deadline } = req.body;
    if (!org) return res.status(400).json({ message: 'Client/organisation name is required' });
    if (!req.file) return res.status(400).json({ message: 'RFP document is required' });

    const isXlsx = /\.xlsx$/i.test(req.file.originalname);
    let handoffFileName = req.file.originalname;
    let handoffPdfPath = fileStorage.toPublicPath(req.file);
    let handoffConversionWarning = '';

    if (isXlsx) {
      const { buffer, warning } = await buildPdfFromXlsxBuffer(fs.readFileSync(req.file.path), {
        fileName: req.file.originalname
      });
      const pdfName = `${path.basename(req.file.path, path.extname(req.file.path))}.pdf`;
      fs.writeFileSync(path.join(path.dirname(req.file.path), pdfName), buffer);

      handoffFileName = `${req.file.originalname.replace(/\.xlsx$/i, '')}.pdf`;
      handoffPdfPath = `/uploads/${pdfName}`;
      handoffConversionWarning = warning;
    }

    const proposal = await Proposal.create({
      title: title || `${org} — RFP Response`,
      org,
      deadline: deadline ? new Date(deadline) : undefined,
      rfpFileName: req.file.originalname,
      rfpFilePath: fileStorage.toPublicPath(req.file),
      handoffFileName,
      handoffPdfPath,
      handoffConversionWarning,
      status: 'Awaiting OneDrive Handoff',
      stage: 'awaiting_handoff',
      job: {
        state: 'awaiting_handoff',
        progress: 20,
        message: 'Waiting for the document to be added to the OneDrive folder'
      }
    });

    res.status(201).json(proposal);
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ message: err.message });
    next(err);
  }
}

module.exports = { uploadRfp };
