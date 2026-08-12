const QaEntry = require('../models/QaEntry');

async function list(req, res, next) {
  try {
    const { q, category, status } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (q) {
      filter.$or = [
        { question: new RegExp(q, 'i') },
        { answer: new RegExp(q, 'i') },
        { tags: new RegExp(q, 'i') }
      ];
    }
    const entries = await QaEntry.find(filter).sort({ createdAt: -1 });
    res.json(entries);
  } catch (err) {
    next(err);
  }
}

async function listPending(req, res, next) {
  try {
    const entries = await QaEntry.find({ status: 'Pending' }).sort({ createdAt: -1 });
    res.json(entries);
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { question, answer } = req.body;
    if (!question || !answer) {
      return res.status(400).json({ message: 'Question and answer are both required' });
    }
    const entry = await QaEntry.create(req.body);
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const existing = await QaEntry.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Q&A entry not found' });

    existing.history.push({
      question: existing.question,
      answer: existing.answer,
      editedBy: req.user?.name || existing.owner
    });
    Object.assign(existing, req.body);
    await existing.save();
    res.json(existing);
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    await QaEntry.findByIdAndDelete(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function approve(req, res, next) {
  try {
    const entry = await QaEntry.findByIdAndUpdate(
      req.params.id,
      { status: 'Approved', uses: 0 },
      { new: true }
    );
    if (!entry) return res.status(404).json({ message: 'Q&A entry not found' });
    res.json(entry);
  } catch (err) {
    next(err);
  }
}

async function reject(req, res, next) {
  try {
    const entry = await QaEntry.findByIdAndUpdate(
      req.params.id,
      { status: 'Rejected' },
      { new: true }
    );
    if (!entry) return res.status(404).json({ message: 'Q&A entry not found' });
    res.json(entry);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, listPending, create, update, remove, approve, reject };
