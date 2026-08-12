const MasterProposal = require('../models/MasterProposal');
const { transaction } = require('../config/db');

async function list(req, res, next) {
  try {
    res.json(MasterProposal.list({ q: req.query.q }));
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { name, isDefault } = req.body;
    if (!name) return res.status(400).json({ message: 'Proposal name is required' });

    const item = transaction(() => {
      if (isDefault) MasterProposal.clearDefaults();
      return MasterProposal.create(req.body);
    });
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const item = transaction(() => {
      if (req.body.isDefault) MasterProposal.clearDefaults();
      return MasterProposal.update(req.params.id, req.body);
    });
    if (!item) return res.status(404).json({ message: 'Master proposal not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

async function setDefault(req, res, next) {
  try {
    const item = MasterProposal.setDefault(req.params.id);
    if (!item) return res.status(404).json({ message: 'Master proposal not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

async function archive(req, res, next) {
  try {
    const existing = MasterProposal.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Master proposal not found' });
    if (existing.isDefault) {
      return res.status(400).json({ message: 'Cannot archive the default template — set another first' });
    }
    res.json(MasterProposal.update(req.params.id, { status: 'archived' }));
  } catch (err) {
    next(err);
  }
}

async function restore(req, res, next) {
  try {
    const item = MasterProposal.update(req.params.id, { status: 'active' });
    if (!item) return res.status(404).json({ message: 'Master proposal not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, update, setDefault, archive, restore };
