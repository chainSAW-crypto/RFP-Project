const Proposal = require('../models/Proposal');
const { buildProposalDocx } = require('../services/docxExport.service');

async function listProposals(req, res, next) {
  try {
    const { q } = req.query;
    const filter = q
      ? { $or: [{ title: new RegExp(q, 'i') }, { org: new RegExp(q, 'i') }] }
      : {};
    const proposals = await Proposal.find(filter).sort({ createdAt: -1 });
    res.json(proposals);
  } catch (err) {
    next(err);
  }
}

async function getProposal(req, res, next) {
  try {
    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

async function updateSection(req, res, next) {
  try {
    const { id, sectionId } = req.params;
    const proposal = await Proposal.findById(id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });

    const section = proposal.sections.id(sectionId);
    if (!section) return res.status(404).json({ message: 'Section not found' });

    const { response, content, sourceUrl, status } = req.body;
    if (response) section.response = response;
    if (content !== undefined) section.content = content;
    if (sourceUrl !== undefined) section.sourceUrl = sourceUrl;
    if (status) section.status = status;
    section.reviewedBy = req.user?.name || 'Reviewer';
    section.reviewedAt = new Date();

    await proposal.save();
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

async function submitForApproval(req, res, next) {
  try {
    const proposal = await Proposal.findByIdAndUpdate(
      req.params.id,
      { status: 'In Review' },
      { new: true }
    );
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

async function finalizeProposal(req, res, next) {
  try {
    const proposal = await Proposal.findByIdAndUpdate(
      req.params.id,
      { status: 'Finalised', stage: 'finalised' },
      { new: true }
    );
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

// Flag queue is derived from sections across all proposals, not a separate
// collection — mirrors how the prototype treats flagged items.
async function listFlags(req, res, next) {
  try {
    const proposals = await Proposal.find({ 'sections.status': 'flagged' });
    const flags = [];
    proposals.forEach((p) => {
      p.sections
        .filter((s) => s.status === 'flagged')
        .forEach((s) => {
          flags.push({
            proposalId: p._id,
            proposalTitle: p.title,
            org: p.org,
            sectionId: s._id,
            title: s.title,
            rfpReq: s.rfpReq,
            content: s.content
          });
        });
    });
    res.json(flags);
  } catch (err) {
    next(err);
  }
}

async function exportProposal(req, res, next) {
  try {
    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });

    const buffer = await buildProposalDocx(proposal);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${proposal.title}.docx"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProposals,
  getProposal,
  updateSection,
  submitForApproval,
  finalizeProposal,
  listFlags,
  exportProposal
};
