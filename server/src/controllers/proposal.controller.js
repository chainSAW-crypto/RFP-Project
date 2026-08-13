const Proposal = require('../models/Proposal');
const fileStorage = require('../services/fileStorage.service');
const { buildProposalDocx } = require('../services/docxExport.service');
const { buildProposalXlsx } = require('../services/xlsxExport.service');
const { parseFlowJson, normalizeRows } = require('../services/flowResultParser.service');
const { computeRollups } = require('../services/proposalRollup.service');
const { safeFilename } = require('../utils/filename');
const { transaction } = require('../config/db');
const {
  COMPLIANCE_STATUSES,
  REVIEW_FLAGS,
  RESPONSE_BY_COMPLIANCE,
  SECTION_STATUS_BY_FLAG
} = require('../constants/compliance');

/** Recomputes the proposal-level summary from its sections and persists it. */
function refreshRollups(proposalId) {
  const proposal = Proposal.findById(proposalId);
  if (!proposal) return null;
  const rollups = computeRollups(proposal);
  return Object.keys(rollups).length ? Proposal.update(proposalId, rollups) : proposal;
}

async function listProposals(req, res, next) {
  try {
    res.json(Proposal.list({ q: req.query.q }));
  } catch (err) {
    next(err);
  }
}

async function getProposal(req, res, next) {
  try {
    const proposal = Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

/**
 * Deletes a proposal outright — its requirement rows go with it via the FK
 * cascade, and the uploaded document plus any converted PDF are removed from
 * disk so a discarded upload doesn't sit there forever.
 *
 * There is no undo and no archive: the source of truth for a re-import is the
 * original document and result JSON, both of which live outside this app.
 */
async function deleteProposal(req, res, next) {
  try {
    const proposal = Proposal.findById(req.params.id);
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });

    if (!Proposal.remove(req.params.id)) {
      return res.status(404).json({ message: 'Proposal not found' });
    }

    // After the row is gone, so a failure here can't leave an orphaned record.
    // The converted PDF and the original can be the same file — dedupe first.
    [...new Set([proposal.rfpFilePath, proposal.handoffPdfPath])].forEach((p) =>
      fileStorage.removePublicPath(p)
    );

    res.json({ deleted: true, _id: proposal._id, title: proposal.title });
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
    const proposal = Proposal.update(req.params.id, {
      stage: 'awaiting_results',
      status: 'Awaiting Results',
      handoffConfirmedAt: new Date(),
      job: {
        state: 'awaiting_results',
        progress: 60,
        message: 'Waiting for the flow to produce the result JSON…'
      }
    });
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

/**
 * Puts the proposal back to "not sent yet".
 *
 * Confirming the handoff is a single unguarded click that hides the download
 * and folder links, so a misclick — or a OneDrive drop that silently failed —
 * used to be unrecoverable from the UI. Refused once results exist, since by
 * then the document demonstrably did arrive.
 */
async function reopenHandoff(req, res, next) {
  try {
    const existing = Proposal.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Proposal not found' });
    if ((existing.sections || []).length) {
      return res
        .status(409)
        .json({ message: 'Results have already been imported for this proposal.' });
    }

    const proposal = Proposal.update(req.params.id, {
      stage: 'awaiting_handoff',
      status: 'Awaiting OneDrive Handoff',
      handoffConfirmedAt: null,
      job: {
        state: 'awaiting_handoff',
        progress: 30,
        message: 'Waiting for the document to be added to the shared folder.'
      }
    });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

/**
 * Accepts the result JSON from the flow's output folder and
 * replaces the proposal's sections with it.
 *
 * Returns a wrapper rather than the bare proposal (the convention elsewhere)
 * because the parser's warnings are the only signal the user gets that a row
 * was guessed at or dropped.
 */
async function importFlowResults(req, res, next) {
  try {
    const { id } = req.params;
    const existing = Proposal.findById(id);
    if (!existing) return res.status(404).json({ message: 'Proposal not found' });

    const { json, rows } = req.body;
    const rawRows = Array.isArray(rows) ? rows : parseFlowJson(json);
    const { sections, warnings, skipped } = normalizeRows(rawRows, {
      rfpFileName: existing.rfpFileName
    });

    const proposal = transaction(() => {
      Proposal.replaceSections(id, sections);
      Proposal.update(id, {
        resultsImportedAt: new Date(),
        importedRowCount: sections.length,
        reviewer: 'Unassigned',
        job: { state: 'done', progress: 100, message: 'Results imported — ready for review.' }
      });
      return refreshRollups(id);
    });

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
 * Validates and collects the patchable fields. Enum members are checked here so
 * the client gets a 400 naming the valid values rather than a CHECK-constraint
 * failure surfacing as a 500.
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
 * Patches one section. A single-row UPDATE, so concurrent edits to different
 * rows in the review table can't overwrite one another.
 */
async function updateSection(req, res, next) {
  try {
    const { id, sectionId } = req.params;
    const { updates, error } = collectSectionUpdates(req.body);
    if (error) return res.status(400).json({ message: error });

    updates.reviewedBy = req.user?.name || 'Reviewer';
    updates.reviewedAt = new Date();

    const proposal = transaction(() => {
      if (!Proposal.updateSection(id, sectionId, updates)) return null;
      return refreshRollups(id);
    });
    if (!proposal) return res.status(404).json({ message: 'Proposal or section not found' });

    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

async function deleteSection(req, res, next) {
  try {
    const { id, sectionId } = req.params;
    if (!Proposal.exists(id)) return res.status(404).json({ message: 'Proposal not found' });

    const proposal = transaction(() => {
      if (!Proposal.deleteSections(id, [sectionId])) return null;
      return refreshRollups(id);
    });
    if (!proposal) return res.status(404).json({ message: 'Section not found' });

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
    if (!Proposal.exists(req.params.id)) return res.status(404).json({ message: 'Proposal not found' });

    const proposal = transaction(() => {
      Proposal.deleteSections(req.params.id, sectionIds);
      return refreshRollups(req.params.id);
    });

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
function buildMergedSection(sources) {
  const sourceClauseIds = sources.map((s) => s.clauseId).filter(Boolean);
  let clauseId = sourceClauseIds.join(', ');
  if (clauseId.length > 80) {
    clauseId = `${sourceClauseIds.slice(0, 3).join(', ')}, +${sourceClauseIds.length - 3} more`;
  }

  return {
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
}

async function mergeSections(req, res, next) {
  try {
    const { sectionIds } = req.body;
    if (!Array.isArray(sectionIds) || sectionIds.length < 2) {
      return res.status(400).json({ message: 'Select at least two rows to merge' });
    }
    if (!Proposal.exists(req.params.id)) return res.status(404).json({ message: 'Proposal not found' });

    const result = transaction(() => {
      const mergedSectionId = Proposal.mergeSections(req.params.id, sectionIds, buildMergedSection);
      if (!mergedSectionId) return null;
      return { mergedSectionId, proposal: refreshRollups(req.params.id) };
    });

    if (!result) {
      return res
        .status(400)
        .json({ message: 'One or more selected rows no longer exist — refresh and try again' });
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function submitForApproval(req, res, next) {
  try {
    const proposal = Proposal.update(req.params.id, { status: 'In Review' });
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

async function finalizeProposal(req, res, next) {
  try {
    const proposal = Proposal.update(req.params.id, { status: 'Finalised', stage: 'finalised' });
    if (!proposal) return res.status(404).json({ message: 'Proposal not found' });
    res.json(proposal);
  } catch (err) {
    next(err);
  }
}

// Flag queue is derived from sections across all proposals, not a separate
// collection. A section is flagged exactly when its reviewFlag is 'Must Review'.
async function listFlags(req, res, next) {
  try {
    res.json(Proposal.listFlagged());
  } catch (err) {
    next(err);
  }
}

async function exportProposal(req, res, next) {
  try {
    const proposal = Proposal.findById(req.params.id);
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
    const proposal = Proposal.findById(req.params.id);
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
  deleteProposal,
  confirmHandoff,
  reopenHandoff,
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
