const { getDb, transaction } = require('../config/db');
const {
  newId,
  nowIso,
  toInt,
  toBool,
  toJsonColumn,
  fromJsonColumn,
  toDateColumn,
  buildUpdate,
  likeFilter
} = require('./_repo');

/**
 * Proposals and their requirement rows.
 *
 * Sections live in their own table rather than as an embedded array, which is
 * what makes the review table's behaviour cheap and correct: editing one cell
 * is an UPDATE of one row (so concurrent edits to different rows cannot clobber
 * each other), and the flag queue is a JOIN instead of scanning every proposal.
 * Explicit `position` preserves the flow's row order through merges and deletes.
 *
 * `complianceStatus` + `reviewFlag` are authoritative; `response` and `status`
 * are derived from them (see constants/compliance.js) and kept in step by the
 * callers that write them.
 */

const PROPOSAL_COLUMNS = [
  'title', 'org', 'rfpFileName', 'rfpFilePath', 'deadline', 'primarySource',
  'historicalMatchCount', 'overallConfidence', 'status', 'stage', 'reviewer', 'createdBy',
  'handoffPdfPath', 'handoffFileName', 'handoffConversionWarning', 'handoffConfirmedAt',
  'resultsImportedAt', 'importedRowCount', 'jobState', 'jobProgress', 'jobMessage'
];

const SECTION_COLUMNS = [
  'clauseId', 'title', 'rfpReq', 'content', 'confidence', 'complianceStatus', 'reviewFlag',
  'isMerged', 'mergedFrom', 'response', 'status', 'source', 'sourceDoc', 'sourceUrl',
  'sourcePage', 'reviewedBy', 'reviewedAt'
];

const DATE_FIELDS = ['deadline', 'handoffConfirmedAt', 'resultsImportedAt'];

function serialiseSection(row) {
  return {
    _id: row.id,
    clauseId: row.clauseId,
    title: row.title,
    rfpReq: row.rfpReq,
    content: row.content,
    confidence: row.confidence,
    complianceStatus: row.complianceStatus,
    reviewFlag: row.reviewFlag,
    isMerged: toBool(row.isMerged),
    mergedFrom: fromJsonColumn(row.mergedFrom),
    response: row.response,
    status: row.status,
    source: row.source,
    sourceDoc: row.sourceDoc,
    sourceUrl: row.sourceUrl,
    sourcePage: row.sourcePage,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

/** Mirrors the Mongoose document shape, including the counts that were virtuals. */
function serialiseProposal(row, sections) {
  return {
    _id: row.id,
    title: row.title,
    org: row.org,
    rfpFileName: row.rfpFileName,
    rfpFilePath: row.rfpFilePath,
    deadline: row.deadline,
    primarySource: row.primarySource,
    historicalMatchCount: row.historicalMatchCount,
    overallConfidence: row.overallConfidence,
    status: row.status,
    stage: row.stage,
    reviewer: row.reviewer,
    createdBy: row.createdBy,
    handoffPdfPath: row.handoffPdfPath,
    handoffFileName: row.handoffFileName,
    handoffConversionWarning: row.handoffConversionWarning,
    handoffConfirmedAt: row.handoffConfirmedAt,
    resultsImportedAt: row.resultsImportedAt,
    importedRowCount: row.importedRowCount,
    job: { state: row.jobState, progress: row.jobProgress, message: row.jobMessage },
    sections,
    flaggedCount: sections.filter((s) => s.status === 'flagged').length,
    reviewedCount: sections.filter((s) => s.status !== 'review').length,
    pendingDecisionCount: sections.filter((s) => s.complianceStatus === 'Needs Decision').length,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

/** Flattens the nested `job` object and normalises dates onto storable columns. */
function toProposalColumns(data) {
  const out = { ...data };
  if (data.job) {
    if (data.job.state !== undefined) out.jobState = data.job.state;
    if (data.job.progress !== undefined) out.jobProgress = data.job.progress;
    if (data.job.message !== undefined) out.jobMessage = data.job.message;
    delete out.job;
  }
  DATE_FIELDS.forEach((f) => {
    if (out[f] !== undefined) out[f] = toDateColumn(out[f]);
  });
  return out;
}

function toSectionColumns(data) {
  const out = { ...data };
  if (out.isMerged !== undefined) out.isMerged = toInt(out.isMerged);
  if (out.mergedFrom !== undefined) out.mergedFrom = toJsonColumn(out.mergedFrom);
  if (out.reviewedAt !== undefined) out.reviewedAt = toDateColumn(out.reviewedAt);
  return out;
}

function loadSections(proposalId) {
  return getDb()
    .prepare('SELECT * FROM sections WHERE proposalId = ? ORDER BY position ASC')
    .all(proposalId)
    .map(serialiseSection);
}

function findById(id) {
  const row = getDb().prepare('SELECT * FROM proposals WHERE id = ?').get(id);
  if (!row) return null;
  return serialiseProposal(row, loadSections(id));
}

function list({ q } = {}) {
  const db = getDb();
  let sql = 'SELECT * FROM proposals';
  let values = [];
  if (q) {
    const { clause, values: v } = likeFilter(['title', 'org'], q);
    sql += ` WHERE ${clause}`;
    values = v;
  }
  sql += ' ORDER BY createdAt DESC';

  return db.prepare(sql).all(...values).map((row) => serialiseProposal(row, loadSections(row.id)));
}

function create(data) {
  const db = getDb();
  const id = newId();
  const ts = nowIso();
  const cols = toProposalColumns(data);

  const present = PROPOSAL_COLUMNS.filter((c) => cols[c] !== undefined);
  const names = ['id', ...present, 'createdAt', 'updatedAt'];
  const values = [id, ...present.map((c) => cols[c]), ts, ts];

  db.prepare(
    `INSERT INTO proposals (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`
  ).run(...values);

  if (Array.isArray(data.sections) && data.sections.length) replaceSections(id, data.sections);
  return findById(id);
}

function update(id, fields) {
  const db = getDb();
  const cols = toProposalColumns(fields);
  const { clause, values, isEmpty } = buildUpdate(cols, PROPOSAL_COLUMNS);
  if (isEmpty) return findById(id);

  const result = db
    .prepare(`UPDATE proposals SET ${clause}, updatedAt = ? WHERE id = ?`)
    .run(...values, nowIso(), id);

  return result.changes ? findById(id) : null;
}

function exists(id) {
  return !!getDb().prepare('SELECT 1 FROM proposals WHERE id = ?').get(id);
}

/** Wholesale replacement, used by the import endpoint. */
function replaceSections(proposalId, sections) {
  return transaction(() => {
    const db = getDb();
    db.prepare('DELETE FROM sections WHERE proposalId = ?').run(proposalId);

    const names = ['id', 'proposalId', 'position', ...SECTION_COLUMNS, 'createdAt', 'updatedAt'];
    const stmt = db.prepare(
      `INSERT INTO sections (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`
    );

    sections.forEach((section, position) => {
      insertSectionRow(stmt, proposalId, position, section);
    });
  });
}

function insertSectionRow(stmt, proposalId, position, section) {
  const ts = nowIso();
  const cols = toSectionColumns(section);
  const defaults = {
    clauseId: '—', title: '', rfpReq: '', content: '', confidence: 0,
    complianceStatus: 'Insufficient Evidence', reviewFlag: 'Must Review',
    isMerged: 0, mergedFrom: '[]', response: 'Partial', status: 'review',
    source: '', sourceDoc: '', sourceUrl: '', sourcePage: 0, reviewedBy: '', reviewedAt: null
  };
  const id = section._id || newId();
  stmt.run(
    id,
    proposalId,
    position,
    ...SECTION_COLUMNS.map((c) => (cols[c] === undefined ? defaults[c] : cols[c])),
    ts,
    ts
  );
  return id;
}

function findSection(proposalId, sectionId) {
  const row = getDb()
    .prepare('SELECT * FROM sections WHERE id = ? AND proposalId = ?')
    .get(sectionId, proposalId);
  return row ? serialiseSection(row) : null;
}

/**
 * Patches one section. A single-row UPDATE, so two edits to different rows can
 * never overwrite each other — the lost-update hazard of rewriting a whole
 * document simply doesn't exist here.
 */
function updateSection(proposalId, sectionId, fields) {
  const cols = toSectionColumns(fields);
  const { clause, values, isEmpty } = buildUpdate(cols, SECTION_COLUMNS);
  if (isEmpty) return findSection(proposalId, sectionId);

  const result = getDb()
    .prepare(`UPDATE sections SET ${clause}, updatedAt = ? WHERE id = ? AND proposalId = ?`)
    .run(...values, nowIso(), sectionId, proposalId);

  return result.changes ? findSection(proposalId, sectionId) : null;
}

function deleteSections(proposalId, sectionIds) {
  return transaction(() => {
    const db = getDb();
    const stmt = db.prepare('DELETE FROM sections WHERE id = ? AND proposalId = ?');
    let removed = 0;
    sectionIds.forEach((sid) => {
      removed += stmt.run(sid, proposalId).changes;
    });
    if (removed) compactPositions(proposalId);
    return removed;
  });
}

/** Renumbers positions to 0..n-1 so ordering stays dense after removals. */
function compactPositions(proposalId) {
  const db = getDb();
  const ids = db
    .prepare('SELECT id FROM sections WHERE proposalId = ? ORDER BY position ASC')
    .all(proposalId);
  const stmt = db.prepare('UPDATE sections SET position = ? WHERE id = ?');
  ids.forEach((row, i) => stmt.run(i, row.id));
}

/**
 * Replaces several sections with one combined row, inserted at the position of
 * the earliest source so the merged requirement stays where the reader expects.
 */
function mergeSections(proposalId, sectionIds, buildMerged) {
  return transaction(() => {
    const db = getDb();
    const placeholders = sectionIds.map(() => '?').join(', ');
    // Document order, not click order, so the result is deterministic.
    const rows = db
      .prepare(
        `SELECT * FROM sections WHERE proposalId = ? AND id IN (${placeholders}) ORDER BY position ASC`
      )
      .all(proposalId, ...sectionIds);

    if (rows.length !== sectionIds.length) return null;

    const sources = rows.map(serialiseSection);
    const insertPosition = rows[0].position;
    const merged = buildMerged(sources);

    db.prepare(`DELETE FROM sections WHERE proposalId = ? AND id IN (${placeholders})`).run(
      proposalId,
      ...sectionIds
    );

    const names = ['id', 'proposalId', 'position', ...SECTION_COLUMNS, 'createdAt', 'updatedAt'];
    const stmt = db.prepare(
      `INSERT INTO sections (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`
    );
    const mergedId = insertSectionRow(stmt, proposalId, insertPosition, merged);

    compactPositions(proposalId);
    return mergedId;
  });
}

/**
 * The flag queue: every Must Review requirement across all proposals. A JOIN
 * here replaces loading each proposal and filtering its sections in JS.
 */
function listFlagged() {
  return getDb()
    .prepare(
      `SELECT s.id AS sectionId, s.clauseId, s.title, s.rfpReq, s.content,
              s.complianceStatus, s.reviewFlag, s.confidence,
              p.id AS proposalId, p.title AS proposalTitle, p.org
         FROM sections s
         JOIN proposals p ON p.id = s.proposalId
        WHERE s.status = 'flagged'
        ORDER BY p.createdAt DESC, s.position ASC`
    )
    .all();
}

/**
 * Deletes one proposal. Its sections go with it through the FK's ON DELETE
 * CASCADE, so there is nothing to clean up by hand — but the uploaded files are
 * the caller's business, since only it knows about disk storage.
 */
function remove(id) {
  return getDb().prepare('DELETE FROM proposals WHERE id = ?').run(id).changes > 0;
}

function removeAll() {
  const db = getDb();
  db.prepare('DELETE FROM sections').run();
  db.prepare('DELETE FROM proposals').run();
}

module.exports = {
  findById,
  list,
  create,
  update,
  exists,
  replaceSections,
  findSection,
  updateSection,
  deleteSections,
  mergeSections,
  listFlagged,
  remove,
  removeAll
};
