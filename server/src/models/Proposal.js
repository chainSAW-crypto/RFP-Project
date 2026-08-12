const mongoose = require('mongoose');
const { Schema } = mongoose;
const { COMPLIANCE_STATUSES, REVIEW_FLAGS } = require('../constants/compliance');

/**
 * One requirement row inside a proposal, populated by pasting the Power
 * Automate flow's result JSON (services/flowResultParser.service.js).
 *
 * `complianceStatus` + `reviewFlag` are authoritative and carry the flow's own
 * vocabulary. `response` and `status` below are DERIVED from them (see
 * constants/compliance.js) purely so the older flag-queue and export code
 * keeps working — nothing should write them directly.
 */
const SectionSchema = new Schema(
  {
    clauseId: { type: String, default: '—' },
    title: { type: String, required: true },
    rfpReq: { type: String, default: '' },
    content: { type: String, default: '' },
    confidence: { type: Number, min: 0, max: 100, default: 0 },

    complianceStatus: { type: String, enum: COMPLIANCE_STATUSES, default: 'Insufficient Evidence' },
    reviewFlag: { type: String, enum: REVIEW_FLAGS, default: 'Must Review' },

    // Set by mergeSections so the merged row can be badged and counted.
    isMerged: { type: Boolean, default: false },
    mergedFrom: { type: [String], default: [] },

    // Derived — see the note above.
    response: { type: String, enum: ['Yes', 'No', 'Partial'], default: 'Partial' },
    status: { type: String, enum: ['auto', 'review', 'flagged'], default: 'review' },

    source: { type: String, default: '' },
    sourceDoc: { type: String, default: '' },
    sourceUrl: { type: String, default: '' },
    sourcePage: { type: Number, default: 0 },
    reviewedBy: { type: String, default: '' },
    reviewedAt: { type: Date }
  },
  { _id: true, timestamps: true }
);

const ProposalSchema = new Schema(
  {
    title: { type: String, required: true },
    org: { type: String, required: true },
    rfpFileName: { type: String, default: '' },
    rfpFilePath: { type: String, default: '' },
    deadline: { type: Date },
    primarySource: { type: String, default: 'SectonaSpecs.xlsx' },
    historicalMatchCount: { type: Number, default: 0 },
    overallConfidence: { type: Number, min: 0, max: 100, default: 0 },

    // The 'Generating…'/'generating'/'queued' members below are legacy: mongoose
    // validates the whole document on save(), so dropping them would make every
    // proposal created before the handoff pivot unsaveable on its next write.
    status: {
      type: String,
      enum: [
        'Generating…',
        'Awaiting OneDrive Handoff',
        'Awaiting Results',
        'In Review',
        'Needs Review',
        'Finalised'
      ],
      default: 'Awaiting OneDrive Handoff'
    },
    stage: {
      type: String,
      enum: ['generating', 'awaiting_handoff', 'awaiting_results', 'review', 'flagged', 'finalised'],
      default: 'awaiting_handoff'
    },
    reviewer: { type: String, default: 'Pending' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    sections: { type: [SectionSchema], default: [] },

    // Manual OneDrive round trip: we write the PDF the user must drop into the
    // client's "RFP Gen" folder, they run the flow themselves, then paste the
    // result JSON back. handoffConfirmedAt is a SERVER timestamp on purpose —
    // it's what lets the wizard's wait timer survive a browser close.
    handoffPdfPath: { type: String, default: '' },
    handoffFileName: { type: String, default: '' },
    handoffConversionWarning: { type: String, default: '' },
    handoffConfirmedAt: { type: Date },
    resultsImportedAt: { type: Date },
    importedRowCount: { type: Number, default: 0 },

    /**
     * No longer a background-job tracker (that pipeline is gone) — this is now
     * the wizard's resume pointer. Same field, new meaning, no migration.
     */
    job: {
      state: {
        type: String,
        enum: [
          'queued',
          'extracting',
          'matching',
          'generating',
          'awaiting_handoff',
          'awaiting_results',
          'done',
          'failed'
        ],
        default: 'awaiting_handoff'
      },
      progress: { type: Number, default: 0 },
      message: { type: String, default: '' }
    }
  },
  { timestamps: true }
);

// Derived counts used by the dashboard/table — kept as virtuals so they never
// go stale relative to the sections array.
ProposalSchema.virtual('flaggedCount').get(function () {
  return this.sections.filter((s) => s.status === 'flagged').length;
});
ProposalSchema.virtual('reviewedCount').get(function () {
  return this.sections.filter((s) => s.status !== 'review').length;
});
// Merged rows a human still has to rule on — the pre-export/finalise warning.
ProposalSchema.virtual('pendingDecisionCount').get(function () {
  return this.sections.filter((s) => s.complianceStatus === 'Needs Decision').length;
});

ProposalSchema.set('toJSON', { virtuals: true });
ProposalSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Proposal', ProposalSchema);
