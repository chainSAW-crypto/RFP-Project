const {
  canonicalCompliance,
  canonicalReviewFlag,
  deriveLegacyFields,
  REVIEW_FLAG_BY_COMPLIANCE
} = require('../constants/compliance');

/**
 * Turns text a user pasted out of the Power Automate flow's result .json into
 * proposal sections.
 *
 * Deliberately forgiving: the input is hand-copied out of a browser, so it
 * arrives with BOMs, markdown fences, "Here's the output:" preambles and — as
 * seen in real samples — a stray leading comma (`[,`). Every repair below is
 * applied ONLY after a strict parse has already failed, so well-formed JSON is
 * never touched, and the repairs are string-aware so a comma inside a `reason`
 * value can't be mistaken for a structural one.
 */

const EXCERPT_RADIUS = 40;

/** Drops a BOM, surrounding whitespace, and ```json fences. */
function stripWrapping(text) {
  let out = text.replace(/^﻿/, '').trim();
  out = out.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '').trim();
  return out;
}

/**
 * Handles "Here is the result: [ ... ] hope that helps" by keeping only the
 * outermost bracketed span. Only used when the text doesn't already start with
 * a JSON opener.
 */
function sliceToOutermostJson(text) {
  if (text.startsWith('[') || text.startsWith('{')) return text;

  const firstArray = text.indexOf('[');
  const lastArray = text.lastIndexOf(']');
  if (firstArray !== -1 && lastArray > firstArray) return text.slice(firstArray, lastArray + 1);

  const firstObj = text.indexOf('{');
  const lastObj = text.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) return text.slice(firstObj, lastObj + 1);

  return text;
}

function nextNonWhitespace(text, from) {
  for (let i = from; i < text.length; i += 1) {
    if (!/\s/.test(text[i])) return text[i];
  }
  return '';
}

/**
 * Removes leading (`[,`), doubled (`,,`) and trailing (`,]`) commas while
 * tracking string state, so text inside a quoted value is copied verbatim.
 */
function repairStructure(text) {
  let out = '';
  let lastMeaningful = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      lastMeaningful = ch;
      continue;
    }

    if (ch === ',') {
      // Leading comma after an opener, or a doubled comma — the opener/comma
      // was the last thing emitted, so this one is spurious.
      if (lastMeaningful === '[' || lastMeaningful === '{' || lastMeaningful === ',' || lastMeaningful === '') {
        continue;
      }
      // Trailing comma before a closer.
      const next = nextNonWhitespace(text, i + 1);
      if (next === ']' || next === '}' || next === '') continue;
    }

    out += ch;
    if (!/\s/.test(ch)) lastMeaningful = ch;
  }

  return out;
}

/** Builds an error a human can act on, quoting the text around the failure. */
function describeParseFailure(err, text) {
  const match = /position (\d+)/.exec(err.message || '');
  if (!match) {
    return `Could not parse the pasted JSON: ${err.message}. Check you copied the whole file, starting with [ and ending with ].`;
  }

  const pos = Number(match[1]);
  const start = Math.max(0, pos - EXCERPT_RADIUS);
  const end = Math.min(text.length, pos + EXCERPT_RADIUS);
  const excerpt = `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ')}${end < text.length ? '…' : ''}`;

  return (
    `Could not parse the pasted JSON at character ${pos}: ${err.message}. ` +
    `Nearby text: ${excerpt} — check you copied the whole file, starting with [ and ending with ].`
  );
}

/** Power Automate often wraps the payload; unwrap the usual suspects. */
function unwrapContainer(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    for (const key of ['results', 'sections', 'value', 'items', 'body', 'rows', 'data']) {
      if (Array.isArray(parsed[key])) return parsed[key];
    }
  }
  return null;
}

/**
 * Parses pasted text into an array of raw rows.
 * Throws an Error with a user-facing `.message` and `.status = 400`.
 */
function parseFlowJson(raw) {
  const cleaned = sliceToOutermostJson(stripWrapping(String(raw ?? '')));

  if (!cleaned) {
    const err = new Error('Paste the contents of the result .json file before importing.');
    err.status = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (strictErr) {
    // Only now try the repairs — a valid document is never rewritten.
    const repaired = repairStructure(cleaned);
    try {
      parsed = JSON.parse(repaired);
    } catch {
      const err = new Error(describeParseFailure(strictErr, cleaned));
      err.status = 400;
      throw err;
    }
  }

  const rows = unwrapContainer(parsed);
  if (!rows) {
    const keys = parsed && typeof parsed === 'object' ? Object.keys(parsed).join(', ') : typeof parsed;
    const err = new Error(
      `Expected a JSON array of requirements but got an object with keys: ${keys}. Paste the array itself, or the object containing a "results" array.`
    );
    err.status = 400;
    throw err;
  }

  if (!rows.length) {
    const err = new Error('The pasted JSON is an empty array — the flow produced no rows for this document.');
    err.status = 400;
    throw err;
  }

  return rows;
}

function firstDefined(row, keys) {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return undefined;
}

/**
 * The flow emits confidence as a 0–1 float. The `<= 1 means fraction` rule also
 * future-proofs a switch to 0–100. Documented lossy edge: a literal 1 reads as
 * 100%, not 1% — correct for every value observed so far.
 */
function toPercent(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  const pct = n <= 1 ? Math.round(n * 100) : Math.round(n);
  return Math.min(100, Math.max(0, pct));
}

function cleanText(value) {
  return String(value ?? '').trim();
}

/**
 * Maps raw flow rows onto SectionSchema shape.
 * Returns { sections, warnings, skipped } — warnings surface in the wizard so
 * the user can see what we had to guess at.
 */
function normalizeRows(rows, { rfpFileName = '' } = {}) {
  const sections = [];
  const warnings = [];
  let skipped = 0;

  rows.forEach((row, index) => {
    const label = `Row ${index + 1}`;

    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      skipped += 1;
      warnings.push(`${label}: skipped — expected an object, got ${Array.isArray(row) ? 'an array' : typeof row}.`);
      return;
    }

    const clauseId = cleanText(firstDefined(row, ['requirement_id', 'requirementId', 'req_id', 'id'])) || '—';
    let title = cleanText(firstDefined(row, ['question', 'Question', 'requirement', 'title']));

    if (!title) {
      if (clauseId !== '—') {
        title = `Requirement ${clauseId}`;
        warnings.push(`${label}: no question text — using "${title}".`);
      } else {
        skipped += 1;
        warnings.push(`${label}: skipped — no question text and no requirement id.`);
        return;
      }
    }

    const rawStatus = firstDefined(row, ['status', 'compliance', 'complianceStatus', 'compliance_status']);
    let complianceStatus = canonicalCompliance(rawStatus);
    let forcedReview = false;
    if (!complianceStatus) {
      complianceStatus = 'Insufficient Evidence';
      forcedReview = true;
      if (rawStatus !== undefined) {
        warnings.push(`${label}: unrecognised status "${cleanText(rawStatus)}" — set to Insufficient Evidence and flagged Must Review.`);
      } else {
        warnings.push(`${label}: no status field — set to Insufficient Evidence and flagged Must Review.`);
      }
    }

    const rawFlag = firstDefined(row, ['review_flag', 'reviewFlag', 'flag']);
    const reviewFlag = forcedReview
      ? 'Must Review'
      : canonicalReviewFlag(rawFlag) || REVIEW_FLAG_BY_COMPLIANCE[complianceStatus] || 'Must Review';

    sections.push({
      clauseId,
      title,
      rfpReq: cleanText(firstDefined(row, ['rfpReq', 'rfp_requirement', 'requirement_text'])),
      content: cleanText(firstDefined(row, ['reason', 'remark', 'justification', 'content', 'answer'])),
      confidence: toPercent(firstDefined(row, ['confidence', 'score', 'match_confidence'])),
      complianceStatus,
      reviewFlag,
      ...deriveLegacyFields({ complianceStatus, reviewFlag }),
      source: 'Power Automate flow',
      sourceDoc: rfpFileName
    });
  });

  if (!sections.length) {
    const err = new Error(
      `None of the ${rows.length} pasted rows had usable requirement text. Check you pasted the compliance result file rather than a log or run summary.`
    );
    err.status = 400;
    throw err;
  }

  return { sections, warnings, skipped };
}

module.exports = { parseFlowJson, normalizeRows, toPercent };
