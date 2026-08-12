/**
 * The compliance vocabulary produced by the client's Power Automate flow,
 * stored verbatim rather than collapsed into the older Yes/No/Partial model —
 * that distinction ("we don't comply" vs "we found no evidence") is the whole
 * point of the review step, and it round-trips out to the .xlsx export.
 *
 * `response` and `status` on SectionSchema are DERIVED from these two fields
 * via the maps below, never edited directly. That keeps the pre-existing
 * flaggedCount/reviewedCount virtuals, listFlags, and FlagQueuePage working
 * untouched: reviewFlag 'Must Review' -> status 'flagged' is exactly what the
 * flag queue already means by "flagged".
 */

// 'Needs Decision' never comes from the flow — merge assigns it so a human
// resolves the combined requirement themselves (see mergeSections).
const COMPLIANCE_STATUSES = [
  'Compliant',
  'Partially Compliant',
  'Non-Compliant',
  'Insufficient Evidence',
  'Needs Decision'
];

const REVIEW_FLAGS = ['None', 'Review Recommended', 'Must Review'];

const SECTION_STATUS_BY_FLAG = {
  None: 'auto',
  'Review Recommended': 'review',
  'Must Review': 'flagged'
};

const RESPONSE_BY_COMPLIANCE = {
  Compliant: 'Yes',
  'Partially Compliant': 'Partial',
  'Non-Compliant': 'No',
  'Insufficient Evidence': 'Partial',
  'Needs Decision': 'Partial'
};

// Fallback flag when the flow omits review_flag — mirrors how it flags its own rows.
const REVIEW_FLAG_BY_COMPLIANCE = {
  Compliant: 'None',
  'Partially Compliant': 'Review Recommended',
  'Non-Compliant': 'Review Recommended',
  'Insufficient Evidence': 'Must Review',
  'Needs Decision': 'Must Review'
};

/**
 * Loose lookup so an unexpected casing/spelling from the flow ("non-compliant",
 * "NONCOMPLIANT", "partial") still lands on the right enum member instead of
 * silently defaulting. Keys are the canonicalised form: lowercased, hyphens and
 * underscores dropped, whitespace collapsed.
 */
function canonicalKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const COMPLIANCE_ALIASES = {
  compliant: 'Compliant',
  'fully compliant': 'Compliant',
  yes: 'Compliant',
  'partially compliant': 'Partially Compliant',
  partial: 'Partially Compliant',
  'partial compliance': 'Partially Compliant',
  'non compliant': 'Non-Compliant',
  noncompliant: 'Non-Compliant',
  'not compliant': 'Non-Compliant',
  no: 'Non-Compliant',
  'insufficient evidence': 'Insufficient Evidence',
  insufficient: 'Insufficient Evidence',
  'no evidence': 'Insufficient Evidence',
  'not found': 'Insufficient Evidence',
  unknown: 'Insufficient Evidence',
  'needs decision': 'Needs Decision'
};

const REVIEW_FLAG_ALIASES = {
  none: 'None',
  ok: 'None',
  'no review': 'None',
  'review recommended': 'Review Recommended',
  recommended: 'Review Recommended',
  'must review': 'Must Review',
  must: 'Must Review',
  required: 'Must Review'
};

function canonicalCompliance(value) {
  return COMPLIANCE_ALIASES[canonicalKey(value)] || null;
}

function canonicalReviewFlag(value) {
  return REVIEW_FLAG_ALIASES[canonicalKey(value)] || null;
}

/** Keeps the derived legacy fields in step with the two authoritative ones. */
function deriveLegacyFields({ complianceStatus, reviewFlag }) {
  return {
    response: RESPONSE_BY_COMPLIANCE[complianceStatus] || 'Partial',
    status: SECTION_STATUS_BY_FLAG[reviewFlag] || 'review'
  };
}

module.exports = {
  COMPLIANCE_STATUSES,
  REVIEW_FLAGS,
  SECTION_STATUS_BY_FLAG,
  RESPONSE_BY_COMPLIANCE,
  REVIEW_FLAG_BY_COMPLIANCE,
  COMPLIANCE_ALIASES,
  REVIEW_FLAG_ALIASES,
  canonicalCompliance,
  canonicalReviewFlag,
  deriveLegacyFields
};
