const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * One question/requirement row inside a proposal. This shape is the contract
 * the AI service (stubbed in services/aiClient.js, real Python service later)
 * must fill in via extractRequirements -> matchRequirements -> generateDraft.
 */
const SectionSchema = new Schema(
  {
    clauseId: { type: String, default: '—' },
    title: { type: String, required: true },
    rfpReq: { type: String, default: '' },
    response: { type: String, enum: ['Yes', 'No', 'Partial'], default: 'Partial' },
    content: { type: String, default: '' },
    confidence: { type: Number, min: 0, max: 100, default: 0 },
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
    status: {
      type: String,
      enum: ['Generating…', 'In Review', 'Needs Review', 'Finalised'],
      default: 'Generating…'
    },
    stage: {
      type: String,
      enum: ['generating', 'review', 'flagged', 'finalised'],
      default: 'generating'
    },
    reviewer: { type: String, default: 'Pending' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    sections: { type: [SectionSchema], default: [] },
    job: {
      state: {
        type: String,
        enum: ['queued', 'extracting', 'matching', 'generating', 'done', 'failed'],
        default: 'queued'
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

ProposalSchema.set('toJSON', { virtuals: true });
ProposalSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Proposal', ProposalSchema);
