const { getDb, transaction } = require('../config/db');
const { newId, nowIso, toInt, toBool, toJsonColumn, fromJsonColumn, buildUpdate, likeFilter } = require('./_repo');

const COLUMNS = ['name', 'version', 'industry', 'productLine', 'owner', 'status', 'isDefault', 'documents'];

function serialise(row) {
  return {
    _id: row.id,
    name: row.name,
    version: row.version,
    industry: row.industry,
    productLine: row.productLine,
    owner: row.owner,
    status: row.status,
    isDefault: toBool(row.isDefault),
    documents: fromJsonColumn(row.documents),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function toColumns(data) {
  const out = { ...data };
  if (out.isDefault !== undefined) out.isDefault = toInt(out.isDefault);
  if (out.documents !== undefined) out.documents = toJsonColumn(out.documents);
  return out;
}

function list({ q } = {}) {
  let sql = 'SELECT * FROM master_proposals';
  let values = [];
  if (q) {
    const filter = likeFilter(['name', 'industry', 'productLine', 'owner'], q);
    sql += ` WHERE ${filter.clause}`;
    values = filter.values;
  }
  sql += ' ORDER BY createdAt DESC';
  return getDb().prepare(sql).all(...values).map(serialise);
}

function findById(id) {
  const row = getDb().prepare('SELECT * FROM master_proposals WHERE id = ?').get(id);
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
    `INSERT INTO master_proposals (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`
  ).run(id, ...present.map((c) => cols[c]), ts, ts);

  return findById(id);
}

function update(id, fields) {
  const cols = toColumns(fields);
  const { clause, values, isEmpty } = buildUpdate(cols, COLUMNS);
  if (isEmpty) return findById(id);

  const result = getDb()
    .prepare(`UPDATE master_proposals SET ${clause}, updatedAt = ? WHERE id = ?`)
    .run(...values, nowIso(), id);
  return result.changes ? findById(id) : null;
}

/** Only one template may be the default; callers clear the rest first. */
function clearDefaults() {
  getDb().prepare('UPDATE master_proposals SET isDefault = 0 WHERE isDefault = 1').run();
}

function setDefault(id) {
  return transaction(() => {
    clearDefaults();
    return update(id, { isDefault: true });
  });
}

function removeAll() {
  getDb().prepare('DELETE FROM master_proposals').run();
}

module.exports = { list, findById, create, update, clearDefaults, setDefault, removeAll };
