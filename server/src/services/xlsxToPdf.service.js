const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

/**
 * Renders a spreadsheet as a text-based PDF table.
 *
 * Exists because the client's Power Automate flow only triggers on PDF
 * creation, but plenty of RFPs arrive as .xlsx — so we convert on their behalf
 * rather than making them round-trip through Excel's Save As.
 *
 * Text is drawn as real text (not an image) so the flow's extraction step can
 * read it. DejaVu Sans is registered in place of PDFKit's built-in Helvetica,
 * which is WinAnsi-only and would silently mangle anything outside Latin-1 —
 * including the em dashes, ✓ marks and ₹/€ symbols common in these sheets.
 */

const REGULAR_FONT = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
const BOLD_FONT = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf');

const PAGE_MARGIN = 36;
const CELL_PADDING = 4;
const HEADER_FILL = '#0D1F38'; // matches .q-table thead in the client's global.css
const MIN_COL_WIDTH = 40;
const MAX_COLUMNS = 12;
const MAX_CELL_CHARS = 1200;

/**
 * exceljs hands back a different shape per cell type; anything unhandled
 * stringifies to "[object Object]" in the PDF, so cover them all explicitly.
 */
function cellText(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toLocaleDateString();
  if (typeof value !== 'object') return String(value);

  if (Array.isArray(value.richText)) return value.richText.map((r) => r.text ?? '').join('');
  if (value.formula !== undefined || value.sharedFormula !== undefined) return String(value.result ?? '');
  if (value.error !== undefined) return String(value.error);
  if (value.hyperlink !== undefined) return String(value.text ?? value.hyperlink ?? '');
  if (value.text !== undefined) return String(value.text);
  return String(value);
}

function clampText(text) {
  const t = text.replace(/\r\n?/g, '\n').trim();
  return t.length > MAX_CELL_CHARS ? `${t.slice(0, MAX_CELL_CHARS)}…` : t;
}

/** Reads one worksheet into a dense array of string rows, trimming empty edges. */
function readSheet(worksheet) {
  const rows = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values = [];
    // row.values is 1-based with a leading hole; walk by index to keep columns aligned.
    for (let c = 1; c <= worksheet.columnCount; c += 1) {
      const cell = row.getCell(c);
      // exceljs reports a merged range's value on every cell in it. Keeping the
      // duplicates would repeat a spanning title across each column and blow the
      // row height up, so only the top-left cell of a merge renders.
      const isMergeSlave = cell.isMerged && cell.master && cell.master.address !== cell.address;
      values.push(isMergeSlave ? '' : clampText(cellText(cell.value)));
    }
    rows.push(values);
  });

  // Drop trailing all-empty columns, then all-empty rows.
  let lastCol = 0;
  rows.forEach((r) => {
    r.forEach((v, i) => {
      if (v) lastCol = Math.max(lastCol, i + 1);
    });
  });
  const trimmed = rows.map((r) => r.slice(0, lastCol)).filter((r) => r.some((v) => v));

  return trimmed;
}

/** Character count at the given percentile, used to size a column to its content. */
function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

/**
 * Distributes the content width across columns.
 *
 * Deliberately sizes by what each column actually contains rather than by the
 * sheet's declared widths: Excel authors routinely leave a column narrow and
 * let it overflow visually, but in a fixed table that column wraps to a dozen
 * lines and drags the whole row's height with it. A column of 100-character
 * URLs needs room regardless of what the sheet says it is.
 *
 * The declared width still contributes, so deliberate layout isn't discarded.
 */
function computeColumnWidths(worksheet, columnCount, contentWidth, rows) {
  const weights = [];
  for (let c = 0; c < columnCount; c += 1) {
    const lengths = rows.map((r) => (r[c] || '').length).filter((n) => n > 0);
    // 75th percentile, so one outlier cell can't claim the whole page.
    const contentWeight = Math.min(60, Math.max(6, percentile(lengths, 0.75)));

    const declaredRaw = worksheet.getColumn(c + 1).width;
    const declaredWeight = Number.isFinite(declaredRaw) && declaredRaw > 0
      ? Math.min(60, Math.max(6, declaredRaw))
      : contentWeight;

    // Favour content but let a wide declared width pull the column open.
    weights.push(contentWeight * 0.75 + declaredWeight * 0.25);
  }

  const total = weights.reduce((a, b) => a + b, 0);
  let widths = weights.map((w) => (w / total) * contentWidth);

  // Lift anything under the floor, then take the difference back off the
  // columns that still have slack.
  const deficit = widths.reduce((sum, w) => sum + Math.max(0, MIN_COL_WIDTH - w), 0);
  if (deficit > 0) {
    const slackTotal = widths.reduce((sum, w) => sum + Math.max(0, w - MIN_COL_WIDTH), 0);
    widths = widths.map((w) => {
      if (w < MIN_COL_WIDTH) return MIN_COL_WIDTH;
      if (slackTotal <= 0) return w;
      return w - (Math.max(0, w - MIN_COL_WIDTH) / slackTotal) * deficit;
    });
  }

  return widths;
}

/**
 * Collects characters the font can't draw so the caller can warn rather than
 * silently emitting blank boxes. DejaVu covers Latin/Greek/Cyrillic/Arabic and
 * common symbols, but not Devanagari or CJK.
 */
function findUnsupportedCharacters(doc, rows) {
  const missing = new Set();
  const font = doc._font;
  if (!font || typeof font.font?.glyphForCodePoint !== 'function') return missing;

  rows.forEach((row) =>
    row.forEach((text) => {
      for (const ch of text) {
        if (ch.trim() === '' || missing.has(ch)) continue;
        try {
          if (font.font.glyphForCodePoint(ch.codePointAt(0)).id === 0) missing.add(ch);
        } catch {
          missing.add(ch);
        }
      }
    })
  );

  return missing;
}

/**
 * Builds the PDF.
 * Returns { buffer, warning } — warning is '' when everything rendered cleanly.
 */
async function buildPdfFromXlsxBuffer(buffer, { fileName = 'spreadsheet.xlsx' } = {}) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const sheets = [];
  workbook.eachSheet((worksheet) => {
    if (worksheet.state === 'hidden' || worksheet.state === 'veryHidden') return;
    const rows = readSheet(worksheet);
    if (rows.length) sheets.push({ worksheet, rows });
  });

  if (!sheets.length) {
    const err = new Error('That spreadsheet has no readable rows — check the file opens in Excel and has data.');
    err.status = 400;
    throw err;
  }

  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: PAGE_MARGIN, bufferPages: true });
  doc.registerFont('body', REGULAR_FONT);
  doc.registerFont('bold', BOLD_FONT);

  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const finished = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const contentWidth = doc.page.width - PAGE_MARGIN * 2;
  const pageBottom = doc.page.height - PAGE_MARGIN;

  const warnings = [];
  const missingChars = new Set();

  sheets.forEach(({ worksheet, rows }, sheetIndex) => {
    if (sheetIndex > 0) doc.addPage();

    let columnCount = Math.max(...rows.map((r) => r.length));
    if (columnCount > MAX_COLUMNS) {
      warnings.push(
        `"${worksheet.name}" has ${columnCount} columns; only the first ${MAX_COLUMNS} were included to keep the text legible.`
      );
      columnCount = MAX_COLUMNS;
    }

    const body = rows.map((r) => {
      const padded = r.slice(0, columnCount);
      while (padded.length < columnCount) padded.push('');
      return padded;
    });

    // Scale the type down as columns multiply, so narrow columns still fit words.
    const fontSize = columnCount <= 5 ? 9 : columnCount <= 8 ? 8 : 7;
    const widths = computeColumnWidths(worksheet, columnCount, contentWidth, body);

    doc.font('body').fontSize(fontSize);
    findUnsupportedCharacters(doc, body).forEach((ch) => missingChars.add(ch));

    // Only repeat a first row that actually looks like column headings. Sheets
    // often open with a merged banner title, and repeating that on every page
    // wastes most of each one.
    const firstRow = body[0] || [];
    const filledCells = firstRow.filter((t) => t).length;
    const looksLikeHeader =
      filledCells >= Math.ceil(columnCount / 2) && firstRow.every((t) => t.length <= 60);

    const headerRow = looksLikeHeader ? body[0] : null;
    const dataRows = looksLikeHeader ? body.slice(1) : body;

    doc.font('bold').fontSize(11).fillColor('#000').text(worksheet.name, PAGE_MARGIN, PAGE_MARGIN);
    let y = PAGE_MARGIN + 20;

    // Never let one cell swallow a whole page — at minimum two rows must fit,
    // otherwise a single long remark paginates forever.
    const maxRowHeight = (pageBottom - PAGE_MARGIN - 20) / 2;

    const measureRow = (cells, font) => {
      doc.font(font).fontSize(fontSize);
      const heights = cells.map((text, i) =>
        doc.heightOfString(text || ' ', { width: widths[i] - CELL_PADDING * 2 })
      );
      return Math.min(Math.max(...heights) + CELL_PADDING * 2, maxRowHeight);
    };

    const drawRow = (cells, font, height, isHeader) => {
      let x = PAGE_MARGIN;
      cells.forEach((text, i) => {
        const w = widths[i];
        if (isHeader) doc.rect(x, y, w, height).fill(HEADER_FILL);
        doc.rect(x, y, w, height).strokeColor('#C8CED8').lineWidth(0.5).stroke();
        doc
          .font(font)
          .fontSize(fontSize)
          .fillColor(isHeader ? '#FFFFFF' : '#111111')
          .text(text || '', x + CELL_PADDING, y + CELL_PADDING, {
            width: w - CELL_PADDING * 2,
            height: height - CELL_PADDING * 2,
            ellipsis: true
          });
        x += w;
      });
      y += height;
    };

    const headerHeight = headerRow ? measureRow(headerRow, 'bold') : 0;
    if (headerRow) drawRow(headerRow, 'bold', headerHeight, true);

    dataRows.forEach((cells) => {
      const height = measureRow(cells, 'body');
      // Break BEFORE drawing, so pdfkit never paginates mid-cell and leaves the
      // grid lines behind on the previous page.
      if (y + height > pageBottom) {
        doc.addPage();
        y = PAGE_MARGIN;
        if (headerRow) drawRow(headerRow, 'bold', headerHeight, true);
      }
      drawRow(cells, 'body', height, false);
    });
  });

  // Page numbers, added once the total is known.
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    // The footer sits in the bottom margin. pdfkit treats any text past the
    // bottom margin as an overflow and helpfully starts a new page — which
    // would double the page count — so drop the margin while writing it.
    const restoreBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font('body')
      .fontSize(7)
      .fillColor('#6B7280')
      .text(
        `${fileName} — page ${i + 1} of ${range.count}`,
        PAGE_MARGIN,
        doc.page.height - PAGE_MARGIN + 8,
        { width: doc.page.width - PAGE_MARGIN * 2, align: 'right', lineBreak: false }
      );
    doc.page.margins.bottom = restoreBottom;
  }

  doc.end();
  const pdf = await finished;

  if (missingChars.size) {
    const sample = [...missingChars].slice(0, 12).join(' ');
    warnings.push(
      `Some characters could not be rendered and were dropped (${sample}). This usually means the sheet contains Devanagari or CJK text — check the PDF before uploading it, or convert that sheet from Excel instead.`
    );
  }

  return { buffer: pdf, warning: warnings.join(' ') };
}

module.exports = { buildPdfFromXlsxBuffer };
