/**
 * Deliberately minimal in-process "queue" — just runs the job async and
 * lets failures update the Proposal's job.state to 'failed'. The point is
 * that callers only ever call enqueue(jobFn), so swapping this for a real
 * BullMQ+Redis queue later (needed once the real AI calls are slow/heavy)
 * doesn't change anything upstream.
 */
function enqueue(jobFn) {
  setImmediate(() => {
    jobFn().catch((err) => console.error('[job] failed:', err));
  });
}

module.exports = { enqueue };
