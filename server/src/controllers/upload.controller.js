const Proposal = require('../models/Proposal');
const fileStorage = require('../services/fileStorage.service');
const { enqueue } = require('../jobs/queue');
const { processRfp } = require('../jobs/processRfp.job');

async function uploadRfp(req, res, next) {
  try {
    const { org, title, deadline } = req.body;
    if (!org) return res.status(400).json({ message: 'Client/organisation name is required' });
    if (!req.file) return res.status(400).json({ message: 'RFP document is required' });

    const proposal = await Proposal.create({
      title: title || `${org} — RFP Response`,
      org,
      deadline: deadline ? new Date(deadline) : undefined,
      rfpFileName: req.file.originalname,
      rfpFilePath: fileStorage.toPublicPath(req.file),
      status: 'Generating…',
      stage: 'generating',
      job: { state: 'queued', progress: 0, message: 'Queued for processing' }
    });

    enqueue(() => processRfp(proposal._id, req.file));

    res.status(201).json(proposal);
  } catch (err) {
    next(err);
  }
}

module.exports = { uploadRfp };
