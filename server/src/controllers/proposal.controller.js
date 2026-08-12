const Proposal = require('../models/Proposal');
const { buildProposalDocx } = require('../services/docxExport.service');
const { buildProposalXlsx } = require('../services/xlsxExport.service');
const { parseFlowJson, normalizeRows } = require('../services/flowResultParser.service');
const { recomputeRollups } = require('../services/proposalRollup.service');
const { safeFilename } = require('../utils/filename');
const {
  COMPLIANCE_STATUSES,
  REVIEW_FLAGS,
  RESPONSE_BY_COMPLIANCE,
  SECTION_STATUS_BY_FLAG
} = require('../constants/compliance');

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

/**
 * Records that the user has dropped the PDF into the client's OneDrive folder.
 * handoffConfirmedAt is stamped server-side so the wizard's "how long has this
 * been running" timer stays correct across a browser close.
 */
async function confirmHandoff(req, res, next) {
  try {
    const proposal = await Proposal.findByIdAndUpdate(
      req.params.id,
      {
        stage: 'awaiting_results',
        status: 'Awaiting Results',
        handoffConfirmedAt: new Date(),
        job: {
          state: 'awaiting_results',
          progress: 60,
          message: 'Waiting for the flow to produce the result JSON…'
        }
      },
      { new: true }
    );
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

/**
 * Accepts the result JSON the user pasted out of the flow's output folder and
 * replaces the proposal's sections with it.
 *
 * Returns a wrapper rather than the bare proposal (the convention elsewhere)
 * because the parser's warnings are the only signal the user gets that a row
 * was guessed at or dropped.
 */
async function importFlowResults(req, res, next) {
  try {
    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });

    const { json, rows } = req.body;
    const rawRows = Array.isArray(rows) ? rows : parseFlowJson(json);
    const { sections, warnings, skipped } = normalizeRows(rawRows, {
      rfpFileName: proposal.rfpFileName
    });

    proposal.sections = sections;
    proposal.resultsImportedAt = new Date();
    proposal.importedRowCount = sections.length;
    proposal.reviewer = 'Unassigned';
    proposal.job = { state: 'done', progress: 100, message: 'Results imported — ready for review.' };
    recomputeRollups(proposal);
    await proposal.save();

    res.json({ proposal, imported: sections.length, skipped, warnings });
  } catch (err) {
    // The parser throws 400s with user-facing copy; anything else is a real fault.
    if (err.status === 400) return res.status(400).json({ message: err.message });
    next(err);
  }
}

const EDITABLE_SECTION_FIELDS = [
  'clauseId',
  'title',
  'rfpReq',
  'content',
  'complianceStatus',
  'reviewFlag',
  'confidence',
  'sourceUrl',
  'sourceDoc'
];

/**
 * Validates and collects the patchable fields. Enum members are checked here
 * rather than left to mongoose because a positional $set bypasses subdocument
 * validators — and because a 400 naming the valid values beats a 500.
 */
function collectSectionUpdates(body) {
  const updates = {};

  for (const field of EDITABLE_SECTION_FIELDS) {
    if (body[field] === undefined) continue;

    if (field === 'confidence') {
      const n = Number(body.confidence);
      if (!Number.isFinite(n)) {
        return { error: `Invalid confidence "${body.confidence}" — must be a number between 0 and 100` };
      }
      updates.confidence = Math.min(100, Math.max(0, Math.round(n)));
      continue;
    }

    if (field === 'complianceStatus' && !COMPLIANCE_STATUSES.includes(body.complianceStatus)) {
      return {
        error: `Invalid complianceStatus "${body.complianceStatus}" — must be one of: ${COMPLIANCE_STATUSES.join(', ')}`
      };
    }

    if (field === 'reviewFlag' && !REVIEW_FLAGS.includes(body.reviewFlag)) {
      return { error: `Invalid reviewFlag "${body.reviewFlag}" — must be one of: ${REVIEW_FLAGS.join(', ')}` };
    }

    if (field === 'title' && !String(body.title).trim()) {
      return { error: 'Requirement text cannot be empty' };
    }

    updates[field] = body[field];
  }

  // Keep the derived legacy fields in step — see constants/compliance.js.
  if (updates.complianceStatus) updates.response = RESPONSE_BY_COMPLIANCE[updates.complianceStatus];
  if (updates.reviewFlag) updates.status = SECTION_STATUS_BY_FLAG[updates.reviewFlag];

  return { updates };
}

/**
 * Patches one section. Uses a positional $set rather than load-mutate-save so
 * that concurrent edits to *different* rows can't clobber each other — the
 * review table autosaves per cell, so that race is otherwise routine.
 */
async function updateSection(req, res, next) {
  try {
    const { id, sectionId } = req.params;
    const { updates, error } = collectSectionUpdates(req.body);
    if (error) return res.status(400).json({ message: error });

    updates.reviewedBy = req.user?.name || 'Reviewer';
    updates.reviewedAt = new Date();

    const $set = {};
    Object.entries(updates).forEach(([key, value]) => {
      $set[`sections.$[el].${key}`] = value;
    });

    const proposal = await Proposal.findOneAndUpdate(
      { _id: id, 'sections._id': sectionId },
      { $set },
      { arrayFilters: [{ 'el._id': sectionId }], new: true }
    );
    if (!proposal) return res.status(404).json({ message: 'Proposal or section not found' });

    // Second write, but it only touches the rollup scalars (mongoose saves a
    // delta of modified paths), so it can't undo a concurrent section edit.
    recomputeRollups(proposal);
    await proposal.save();

    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

async function deleteSection(req, res, next) {
  try {
    const { id, sectionId } = req.params;
    const proposal = await Proposal.findById(id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    if (!proposal.sections.id(sectionId)) return res.status(404).json({ message: 'Section not found' });

    proposal.sections.pull(sectionId);
    recomputeRollups(proposal);
    await proposal.save();

    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

async function bulkDeleteSections(req, res, next) {
  try {
    const { sectionIds } = req.body;
    if (!Array.isArray(sectionIds) || !sectionIds.length) {
      return res.status(400).json({ message: 'Select at least one row to delete' });
    }

    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });

    sectionIds.forEach((sid) => proposal.sections.pull(sid));
    recomputeRollups(proposal);
    await proposal.save();

    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

const joinNonEmpty = (values, separator = '\n\n') =>
  values.map((v) => String(v ?? '').trim()).filter(Boolean).join(separator);

/**
 * Combines several requirements into one row: the questions and reasons are
 * consolidated, but the compliance verdict deliberately is NOT computed — it
 * lands on 'Needs Decision' so a human rules on the combined requirement. Every
 * field stays a normal section field, so the row remains inline-editable.
 */
async function mergeSections(req, res, next) {
  try {
    const { sectionIds } = req.body;
    if (!Array.isArray(sectionIds) || sectionIds.length < 2) {
      return res.status(400).json({ message: 'Select at least two rows to merge' });
    }

    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });

    const wanted = new Set(sectionIds.map(String));
    // Document order, not the order they were clicked, so output is deterministic.
    const indices = [];
    proposal.sections.forEach((s, i) => {
      if (wanted.has(String(s._id))) indices.push(i);
    });

    if (indices.length !== wanted.size) {
      return res
        .status(400)
        .json({ message: 'One or more selected rows no longer exist — refresh and try again' });
    }

    const sources = indices.map((i) => proposal.sections[i]);
    const insertIndex = indices[0];
    const sourceClauseIds = sources.map((s) => s.clauseId).filter(Boolean);

    let clauseId = sourceClauseIds.join(', ');
    if (clauseId.length > 80) clauseId = `${sourceClauseIds.slice(0, 3).join(', ')}, +${sourceClauseIds.length - 3} more`;

    const merged = {
      clauseId: clauseId || '—',
      title: joinNonEmpty(sources.map((s) => s.title)),
      rfpReq: joinNonEmpty(sources.map((s) => s.rfpReq)),
      content: joinNonEmpty(sources.map((s) => s.content)),
      // Most conservative of the sources; advisory only, the user decides.
      confidence: Math.min(...sources.map((s) => s.confidence || 0)),
      complianceStatus: 'Needs Decision',
      reviewFlag: 'Must Review',
      response: RESPONSE_BY_COMPLIANCE['Needs Decision'],
      status: SECTION_STATUS_BY_FLAG['Must Review'],
      isMerged: true,
      mergedFrom: sourceClauseIds,
      source: 'Merged',
      sourceDoc: sources[0].sourceDoc,
      sourceUrl: sources[0].sourceUrl
    };

    sectionIds.forEach((sid) => proposal.sections.pull(sid));
    proposal.sections.splice(Math.min(insertIndex, proposal.sections.length), 0, merged);
    recomputeRollups(proposal);
    await proposal.save();

    res.json({ proposal, mergedSectionId: proposal.sections[insertIndex]._id });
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
// collection — mirrors how the prototype treats flagged items. A section is
// flagged exactly when its reviewFlag is 'Must Review'.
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
            clauseId: s.clauseId,
            title: s.title,
            rfpReq: s.rfpReq,
            content: s.content,
            complianceStatus: s.complianceStatus,
            reviewFlag: s.reviewFlag,
            confidence: s.confidence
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
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(proposal.title)}.docx"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

/**
 * The primary export. Stays unauthenticated deliberately — the client triggers
 * it with window.open, which cannot attach the axios Bearer interceptor.
 */
async function exportProposalXlsx(req, res, next) {
  try {
    const proposal = await Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });

    const buffer = await buildProposalXlsx(proposal);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(proposal.title)}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProposals,
  getProposal,
  confirmHandoff,
  importFlowResults,
  updateSection,
  deleteSection,
  bulkDeleteSections,
  mergeSections,
  submitForApproval,
  finalizeProposal,
  listFlags,
  exportProposal,
  exportProposalXlsx
};
