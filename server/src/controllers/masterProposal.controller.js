const MasterProposal = require('../models/MasterProposal');

async function list(req, res, next) {
  try {
    const { q } = req.query;
    const filter = q
      ? {
          $or: [
            { name: new RegExp(q, 'i') },
            { industry: new RegExp(q, 'i') },
            { productLine: new RegExp(q, 'i') },
            { owner: new RegExp(q, 'i') }
          ]
        }
      : {};
    const items = await MasterProposal.find(filter).sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { name, isDefault } = req.body;
    if (!name) return res.status(400).json({ message: 'Proposal name is required' });

    if (isDefault) await MasterProposal.updateMany({}, { isDefault: false });

    const item = await MasterProposal.create(req.body);
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    if (req.body.isDefault) await MasterProposal.updateMany({}, { isDefault: false });
    const item = await MasterProposal.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!item) return res.status(404).json({ message: 'Master proposal not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

async function setDefault(req, res, next) {
  try {
    await MasterProposal.updateMany({}, { isDefault: false });
    const item = await MasterProposal.findByIdAndUpdate(
      req.params.id,
      { isDefault: true },
      { new: true }
    );
    if (!item) return res.status(404).json({ message: 'Master proposal not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

async function archive(req, res, next) {
  try {
    const item = await MasterProposal.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Master proposal not found' });
    if (item.isDefault) {
      return res.status(400).json({ message: 'Cannot archive the default template — set another first' });
    }
    item.status = 'archived';
    await item.save();
    res.json(item);
  } catch (err) {
    next(err);
  }
}

async function restore(req, res, next) {
  try {
    const item = await MasterProposal.findByIdAndUpdate(
      req.params.id,
      { status: 'active' },
      { new: true }
    );
    if (!item) return res.status(404).json({ message: 'Master proposal not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, update, setDefault, archive, restore };
