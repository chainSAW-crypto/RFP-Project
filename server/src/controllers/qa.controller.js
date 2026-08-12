const QaEntry = require('../models/QaEntry');

async function list(req, res, next) {
  try {
    const { q, category, status } = req.query;
    res.json(QaEntry.list({ q, category, status }));
  } catch (err) {
    next(err);
  }
}

async function listPending(req, res, next) {
  try {
    res.json(QaEntry.list({ status: 'Pending' }));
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
    res.status(201).json(QaEntry.create(req.body));
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const existing = QaEntry.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Q&A entry not found' });

    // Keep an edit trail of the previous wording before overwriting it.
    const history = [
      ...existing.history,
      {
        question: existing.question,
        answer: existing.answer,
        editedBy: req.user?.name || existing.owner,
        editedAt: new Date().toISOString()
      }
    ];

    res.json(QaEntry.update(req.params.id, { ...req.body, history }));
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    QaEntry.remove(req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function approve(req, res, next) {
  try {
    const entry = QaEntry.update(req.params.id, { status: 'Approved', uses: 0 });
    if (!entry) return res.status(404).json({ message: 'Q&A entry not found' });
    res.json(entry);
  } catch (err) {
    next(err);
  }
}

async function reject(req, res, next) {
  try {
    const entry = QaEntry.update(req.params.id, { status: 'Rejected' });
    if (!entry) return res.status(404).json({ message: 'Q&A entry not found' });
    res.json(entry);
  } catch (err) {
    next(err);
  }
}

module.exports = { list, listPending, create, update, remove, approve, reject };
