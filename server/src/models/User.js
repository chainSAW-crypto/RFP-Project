const { getDb } = require('../config/db');
const { newId, nowIso } = require('./_repo');

function serialise(row) {
  return {
    _id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function findByEmail(email) {
  const row = getDb()
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(String(email || '').trim().toLowerCase());
  return row ? serialise(row) : null;
}

function findById(id) {
  const row = getDb().prepare('SELECT * FROM users WHERE id = ?').get(id);
  return row ? serialise(row) : null;
}

function create({ name, email, passwordHash, role = 'reviewer' }) {
  const id = newId();
  const ts = nowIso();
  getDb()
    .prepare(
      'INSERT INTO users (id, name, email, passwordHash, role, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(id, name, String(email).trim().toLowerCase(), passwordHash, role, ts, ts);
  return findById(id);
}

function removeAll() {
  getDb().prepare('DELETE FROM users').run();
}

module.exports = { findByEmail, findById, create, removeAll };
