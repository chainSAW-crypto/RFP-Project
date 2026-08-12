export function confColor(c) {
  if (!c) return 'var(--txt3)';
  if (c >= 85) return 'var(--green)';
  if (c >= 60) return '#C48010';
  if (c >= 40) return 'var(--red)';
  return 'var(--orange)';
}

export function confBarColor(c) {
  if (c >= 85) return 'var(--green)';
  if (c >= 60) return '#C48010';
  return 'var(--red)';
}

export function confPct(c) {
  if (c >= 85) return 'hi';
  if (c >= 60) return 'med';
  return 'lo';
}
