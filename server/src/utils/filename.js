/**
 * Makes a proposal title safe to interpolate into a Content-Disposition header.
 * Without this a title containing a quote or newline corrupts the header (and
 * lets a user influence the response headers), which browsers handle badly.
 */
function safeFilename(value) {
  return (
    String(value ?? '')
      .replace(/[^\w.\- ]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'export'
  );
}

module.exports = { safeFilename };
