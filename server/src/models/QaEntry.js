const { getDb } = require('../config/db');
const { newId, nowIso, toJsonColumn, fromJsonColumn, buildUpdate } = require('./_repo');

const COLUMNS = ['question', 'answer', 'category', 'area', 'tags', 'owner', 'status', 'uses', 'history'];

function serialise(row) {
  return {
    _id: row.id,
    question: row.question,
    answer: row.answer,
    category: row.category,
    area: row.area,
    tags: fromJsonColumn(row.tags),
    owner: row.owner,
    status: row.status,
    uses: row.uses,
    history: fromJsonColumn(row.history),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function toColumns(data) {
  const out = { ...data };
  if (out.tags !== undefined) out.tags = toJsonColumn(out.tags);
  if (out.history !== undefined) out.history = toJsonColumn(out.history);
  return out;
}

function list({ q, category, status } = {}) {
  const where = [];
  const values = [];
  if (status) {
    where.push('status = ?');
    values.push(status);
  }
  if (category) {
    where.push('category = ?');
    values.push(category);
  }
  if (q) {
    // tags is a JSON array column; a LIKE over its text matches any member.
    where.push('(question LIKE ? COLLATE NOCASE OR answer LIKE ? COLLATE NOCASE OR tags LIKE ? COLLATE NOCASE)');
    values.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const sql = `SELECT * FROM qa_entries${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY createdAt DESC`;
  return getDb().prepare(sql).all(...values).map(serialise);
}

function findById(id) {
  const row = getDb().prepare('SELECT * FROM qa_entries WHERE id = ?').get(id);
  return row ? serialise(row) : null;
}

function create(data) {
  const db = getDb();
  const id = newId();
  const ts = nowIso();
  const cols = toColumns(data);
  const present = COLUMNS.filter((c) => cols[c] !== undefined);
  const names = ['id', ...present, 'createdAt', 'updatedAt'];

  db.prepare(
    `INSERT INTO qa_entries (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`
  ).run(id, ...present.map((c) => cols[c]), ts, ts);

  return findById(id);
}

function update(id, fields) {
  const cols = toColumns(fields);
  const { clause, values, isEmpty } = buildUpdate(cols, COLUMNS);
  if (isEmpty) return findById(id);

  const result = getDb()
    .prepare(`UPDATE qa_entries SET ${clause}, updatedAt = ? WHERE id = ?`)
    .run(...values, nowIso(), id);
  return result.changes ? findById(id) : null;
}

function remove(id) {
  return getDb().prepare('DELETE FROM qa_entries WHERE id = ?').run(id).changes;
}

function removeAll() {
  getDb().prepare('DELETE FROM qa_entries').run();
}

module.exports = { list, findById, create, update, remove, removeAll };
