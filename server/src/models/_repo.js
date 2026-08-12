const crypto = require('crypto');

/**
 * Shared plumbing for the repository modules in this folder.
 *
 * Rows are serialised with an `_id` key rather than `id` so the API shape is
 * unchanged from the Mongoose version — the whole frontend keys off `_id`.
 */

const newId = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

/** SQLite has no boolean type; 0/1 in, real booleans out. */
const toInt = (value) => (value ? 1 : 0);
const toBool = (value) => value === 1 || value === true;

function toJsonColumn(value) {
  return JSON.stringify(Array.isArray(value) || (value && typeof value === 'object') ? value : []);
}

function fromJsonColumn(value, fallback = []) {
  if (value === null || value === undefined) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

/**
 * Dates round-trip as ISO strings, which is what JSON.stringify produced for
 * Mongoose Dates anyway — so the client sees exactly what it saw before.
 */
function toDateColumn(value) {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Builds `SET a = ?, b = ?` plus the matching values, skipping undefined so a
 * partial patch only touches the fields it names.
 */
function buildUpdate(fields, allowed) {
  const columns = [];
  const values = [];
  for (const key of allowed) {
    if (fields[key] === undefined) continue;
    columns.push(`${key} = ?`);
    values.push(fields[key]);
  }
  return { clause: columns.join(', '), values, isEmpty: columns.length === 0 };
}

/** Case-insensitive LIKE across several columns — replaces Mongoose's $or of RegExps. */
function likeFilter(columns, term) {
  const clause = `(${columns.map((c) => `${c} LIKE ? COLLATE NOCASE`).join(' OR ')})`;
  const values = columns.map(() => `%${term}%`);
  return { clause, values };
}

module.exports = {
  newId,
  nowIso,
  toInt,
  toBool,
  toJsonColumn,
  fromJsonColumn,
  toDateColumn,
  buildUpdate,
  likeFilter
};
