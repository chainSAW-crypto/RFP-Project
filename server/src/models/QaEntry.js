const mongoose = require('mongoose');
const { Schema } = mongoose;

const HistoryEntrySchema = new Schema(
  {
    question: String,
    answer: String,
    editedBy: String,
    editedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const QaEntrySchema = new Schema(
  {
    question: { type: String, required: true },
    answer: { type: String, required: true },
    category: { type: String, default: 'General' },
    area: { type: String, default: 'PAM Core' },
    tags: { type: [String], default: [] },
    owner: { type: String, default: 'You' },
    status: { type: String, enum: ['Draft', 'Pending', 'Approved', 'Rejected'], default: 'Draft' },
    uses: { type: Number, default: 0 },
    history: { type: [HistoryEntrySchema], default: [] }
  },
  { timestamps: true }
);

module.exports = mongoose.model('QaEntry', QaEntrySchema);
