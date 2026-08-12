const mongoose = require('mongoose');
const { Schema } = mongoose;

const DocumentRefSchema = new Schema(
  {
    filename: String,
    path: String,
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const MasterProposalSchema = new Schema(
  {
    name: { type: String, required: true },
    version: { type: String, default: 'v1.0' },
    industry: { type: String, default: 'All Industries' },
    productLine: { type: String, default: 'PAM Core' },
    owner: { type: String, default: '—' },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
    isDefault: { type: Boolean, default: false },
    documents: { type: [DocumentRefSchema], default: [] }
  },
  { timestamps: true }
);

module.exports = mongoose.model('MasterProposal', MasterProposalSchema);
