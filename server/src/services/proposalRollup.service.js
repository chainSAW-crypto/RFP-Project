/**
 * Recomputes the proposal-level fields that summarise its sections. Called by
 * every handler that mutates sections (import, patch, delete, merge) so the
 * dashboard never drifts from the rows underneath it.
 *
 * Mutates in place and returns nothing — the caller still owns the save().
 */
function recomputeRollups(proposal) {
  const sections = proposal.sections || [];

  proposal.overallConfidence = sections.length
    ? Math.round(sections.reduce((sum, s) => sum + (s.confidence || 0), 0) / sections.length)
    : 0;

  // A finalised proposal stays finalised — recomputing must not silently
  // reopen something a reviewer has already signed off.
  if (proposal.stage === 'finalised') return;

  // Nothing imported yet: leave the handoff stages alone, they're driven by the
  // wizard rather than by section contents.
  if (!sections.length) return;

  const needsAttention = sections.some(
    (s) => s.reviewFlag === 'Must Review' || s.complianceStatus === 'Needs Decision'
  );

  proposal.stage = needsAttention ? 'flagged' : 'review';
  proposal.status = needsAttention ? 'Needs Review' : 'In Review';
}

module.exports = { recomputeRollups };
