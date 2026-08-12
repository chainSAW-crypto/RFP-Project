/**
 * Mirrors server/src/constants/compliance.js. Kept in its own module rather
 * than exported from a page because .oxlintrc.json enables
 * react/only-export-components.
 */

export const COMPLIANCE_STATUSES = [
  'Compliant',
  'Partially Compliant',
  'Non-Compliant',
  'Insufficient Evidence',
  'Needs Decision'
];

export const REVIEW_FLAGS = ['None', 'Review Recommended', 'Must Review'];

// Row tint + badge per status, using the tokens already in global.css.
export const STATUS_STYLE = {
  Compliant: { bg: 'var(--green-bg)', badge: 'b-fin', short: 'Compliant' },
  'Partially Compliant': { bg: 'var(--amber-bg)', badge: 'b-rev', short: 'Partial' },
  'Non-Compliant': { bg: 'var(--red-bg)', badge: 'b-flag', short: 'Non-Compliant' },
  'Insufficient Evidence': { bg: 'var(--orange-bg)', badge: 'b-flag', short: 'No Evidence' },
  'Needs Decision': { bg: 'var(--purple-bg)', badge: 'b-pending', short: 'Needs Decision' }
};

export const FLAG_BADGE = {
  None: 'b-fin',
  'Review Recommended': 'b-rev',
  'Must Review': 'b-flag'
};
