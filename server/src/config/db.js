const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { sqlitePath } = require('./env');

/**
 * The only file that touches the SQLite driver directly.
 *
 * Uses node:sqlite (built into Node 22.5+) so there is no native module to
 * compile and no database server to run. Swapping to better-sqlite3 — for an
 * older Node — means changing the import and `new DatabaseSync(...)` here and
 * nothing else; the API used below is common to both.
 *
 * Calls are synchronous by design. SQLite reads/writes are local file I/O in
 * the microsecond range, so an async wrapper would add complexity and no
 * concurrency; the repository layer stays sync and the controllers stay async.
 */

let db = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS proposals (
  id                       TEXT PRIMARY KEY,
  title                    TEXT NOT NULL,
  org                      TEXT NOT NULL,
  rfpFileName              TEXT NOT NULL DEFAULT '',
  rfpFilePath              TEXT NOT NULL DEFAULT '',
  deadline                 TEXT,
  primarySource            TEXT NOT NULL DEFAULT 'SectonaSpecs.xlsx',
  historicalMatchCount     INTEGER NOT NULL DEFAULT 0,
  overallConfidence        INTEGER NOT NULL DEFAULT 0,
  status                   TEXT NOT NULL DEFAULT 'Awaiting OneDrive Handoff'
                             CHECK (status IN ('Generating…','Awaiting OneDrive Handoff','Awaiting Results','In Review','Needs Review','Finalised')),
  stage                    TEXT NOT NULL DEFAULT 'awaiting_handoff'
                             CHECK (stage IN ('generating','awaiting_handoff','awaiting_results','review','flagged','finalised')),
  reviewer                 TEXT NOT NULL DEFAULT 'Pending',
  createdBy                TEXT,
  handoffPdfPath           TEXT NOT NULL DEFAULT '',
  handoffFileName          TEXT NOT NULL DEFAULT '',
  handoffConversionWarning TEXT NOT NULL DEFAULT '',
  handoffConfirmedAt       TEXT,
  resultsImportedAt        TEXT,
  importedRowCount         INTEGER NOT NULL DEFAULT 0,
  jobState                 TEXT NOT NULL DEFAULT 'awaiting_handoff'
                             CHECK (jobState IN ('queued','extracting','matching','generating','awaiting_handoff','awaiting_results','done','failed')),
  jobProgress              INTEGER NOT NULL DEFAULT 0,
  jobMessage               TEXT NOT NULL DEFAULT '',
  createdAt                TEXT NOT NULL,
  updatedAt                TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sections (
  id               TEXT PRIMARY KEY,
  proposalId       TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  position         INTEGER NOT NULL,
  clauseId         TEXT NOT NULL DEFAULT '—',
  title            TEXT NOT NULL,
  rfpReq           TEXT NOT NULL DEFAULT '',
  content          TEXT NOT NULL DEFAULT '',
  confidence       INTEGER NOT NULL DEFAULT 0 CHECK (confidence BETWEEN 0 AND 100),
  complianceStatus TEXT NOT NULL DEFAULT 'Insufficient Evidence'
                     CHECK (complianceStatus IN ('Compliant','Partially Compliant','Non-Compliant','Insufficient Evidence','Needs Decision')),
  reviewFlag       TEXT NOT NULL DEFAULT 'Must Review'
                     CHECK (reviewFlag IN ('None','Review Recommended','Must Review')),
  isMerged         INTEGER NOT NULL DEFAULT 0,
  mergedFrom       TEXT NOT NULL DEFAULT '[]',
  response         TEXT NOT NULL DEFAULT 'Partial' CHECK (response IN ('Yes','No','Partial')),
  status           TEXT NOT NULL DEFAULT 'review' CHECK (status IN ('auto','review','flagged')),
  source           TEXT NOT NULL DEFAULT '',
  sourceDoc        TEXT NOT NULL DEFAULT '',
  sourceUrl        TEXT NOT NULL DEFAULT '',
  sourcePage       INTEGER NOT NULL DEFAULT 0,
  reviewedBy       TEXT NOT NULL DEFAULT '',
  reviewedAt       TEXT,
  createdAt        TEXT NOT NULL,
  updatedAt        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sections_proposal ON sections(proposalId, position);
CREATE INDEX IF NOT EXISTS idx_sections_status   ON sections(status);

CREATE TABLE IF NOT EXISTS master_proposals (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  version     TEXT NOT NULL DEFAULT 'v1.0',
  industry    TEXT NOT NULL DEFAULT 'All Industries',
  productLine TEXT NOT NULL DEFAULT 'PAM Core',
  owner       TEXT NOT NULL DEFAULT '—',
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  isDefault   INTEGER NOT NULL DEFAULT 0,
  documents   TEXT NOT NULL DEFAULT '[]',
  createdAt   TEXT NOT NULL,
  updatedAt   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qa_entries (
  id        TEXT PRIMARY KEY,
  question  TEXT NOT NULL,
  answer    TEXT NOT NULL,
  category  TEXT NOT NULL DEFAULT 'General',
  area      TEXT NOT NULL DEFAULT 'PAM Core',
  tags      TEXT NOT NULL DEFAULT '[]',
  owner     TEXT NOT NULL DEFAULT 'You',
  status    TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Pending','Approved','Rejected')),
  uses      INTEGER NOT NULL DEFAULT 0,
  history   TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL UNIQUE,
  passwordHash TEXT NOT NULL,
  role         TEXT NOT NULL DEFAULT 'reviewer' CHECK (role IN ('reviewer','approver','admin')),
  createdAt    TEXT NOT NULL,
  updatedAt    TEXT NOT NULL
);
`;

function connectDB() {
  if (db) return db;

  if (sqlitePath !== ':memory:') {
    fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }

  db = new DatabaseSync(sqlitePath);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON'); // sections cascade-delete with their proposal
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec(SCHEMA);

  console.log(`[db] sqlite ready -> ${sqlitePath}`);
  return db;
}

function getDb() {
  if (!db) throw new Error('Database not initialised — call connectDB() first');
  return db;
}

/** Runs fn in a transaction, rolling back if it throws. Nested calls just join the outer one. */
let depth = 0;
function transaction(fn) {
  const conn = getDb();
  if (depth > 0) return fn();

  depth += 1;
  conn.exec('BEGIN');
  try {
    const result = fn();
    conn.exec('COMMIT');
    return result;
  } catch (err) {
    conn.exec('ROLLBACK');
    throw err;
  } finally {
    depth -= 1;
  }
}

function closeDB() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = connectDB;
module.exports.connectDB = connectDB;
module.exports.getDb = getDb;
module.exports.transaction = transaction;
module.exports.closeDB = closeDB;
