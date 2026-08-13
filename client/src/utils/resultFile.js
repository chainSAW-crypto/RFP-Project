/**
 * Deciding which file in the results folder belongs to which proposal.
 *
 * The flow names its output after the document it processed, and that name is
 * the only link between the two: the result JSON itself carries no filename, no
 * proposal id, nothing (see server/src/fixtures/sampleFlowResult.json). Pulling
 * the wrong file would silently populate a proposal with another client's
 * requirements, so both halves below — the name *and* the timestamp — have to
 * agree before anything is imported.
 *
 * Pure functions, no Graph types: `item` is any object with the two date fields.
 */

/**
 * Names worth trying, most likely first.
 *
 * `Foo.pdf` -> `Foo.json`, plus `Foo.pdf.json` because flows that build the
 * output name by concatenation rather than replacement are common and the
 * second lookup is cheap.
 */
export function candidateResultNames(handoffFileName) {
  const name = String(handoffFileName || '').trim();
  if (!name) return [];

  const base = name.replace(/\.[^.\\/]+$/, '');
  const candidates = [`${base}.json`, `${name}.json`];

  return [...new Set(candidates.filter((candidate) => candidate !== '.json'))];
}

/**
 * True when the file is new enough to belong to this proposal.
 *
 * The floor is the proposal's own creation time rather than handoffConfirmedAt,
 * because "I've added it" is clicked by a human who may well wander off and
 * confirm ten minutes after actually dropping the file — by which point a
 * legitimate result could already have landed. The proposal always exists
 * before its document is uploaded anywhere, so createdAt is the earliest
 * defensible floor while still excluding last month's run of the same RFP.
 *
 * lastModified is considered alongside created because re-running the same
 * filename overwrites in place, which leaves createdDateTime pointing at the
 * original run.
 */
export function isFreshEnough(item, notBefore) {
  if (!notBefore) return true;

  const floor = new Date(notBefore).getTime();
  if (Number.isNaN(floor)) return true;

  const stamps = [item?.lastModifiedDateTime, item?.createdDateTime]
    .map((value) => new Date(value || 0).getTime())
    .filter((value) => !Number.isNaN(value) && value > 0);

  if (!stamps.length) return false;
  return Math.max(...stamps) >= floor;
}
