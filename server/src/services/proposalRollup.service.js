/**
 * Derives the proposal-level summary from its sections, so the dashboard never
 * drifts from the rows underneath it.
 *
 * Returns the fields to persist rather than mutating — the caller owns the
 * write, and returning only what changed keeps the UPDATE narrow.
 */
function computeRollups(proposal) {
  const sections = proposal.sections || [];

  const rollups = {
    overallConfidence: sections.length
      ? Math.round(sections.reduce((sum, s) => sum + (s.confidence || 0), 0) / sections.length)
      : 0
  };

  // A finalised proposal stays finalised — recomputing must not silently
  // reopen something a reviewer has already signed off.
  if (proposal.stage === 'finalised') return rollups;

  // Nothing imported yet: leave the handoff stages alone, they're driven by the
  // wizard rather than by section contents.
  if (!sections.length) return rollups;

  const needsAttention = sections.some(
    (s) => s.reviewFlag === 'Must Review' || s.complianceStatus === 'Needs Decision'
  );

  rollups.stage = needsAttention ? 'flagged' : 'review';
  rollups.status = needsAttention ? 'Needs Review' : 'In Review';
  return rollups;
}

module.exports = { computeRollups };
