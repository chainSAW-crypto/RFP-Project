const ExcelJS = require('exceljs');
const { COMPLIANCE_STATUSES } = require('../constants/compliance');

/**
 * Builds the .xlsx a reviewer hands back to the client — the end of the line
 * for a proposal.
 *
 * complianceStatus is written VERBATIM rather than mapped back to Yes/No: the
 * whole reason the native four-state vocabulary is stored is so "Insufficient
 * Evidence" doesn't arrive at the client indistinguishable from "Non-Compliant".
 * 'Needs Decision' exports verbatim too, and the UI warns before exporting when
 * any rows still hold it.
 */

// Same palette as the compliance table in the client's global.css, so the
// spreadsheet reads like the screen it came from.
const STATUS_FILL = {
  Compliant: 'FFEAF5E4',
  'Partially Compliant': 'FFFEF0D7',
  'Non-Compliant': 'FFFDF0F0',
  'Insufficient Evidence': 'FFFFF3E0',
  'Needs Decision': 'FFEEEDFE'
};

const HEADER_FILL = 'FF0D1F38';

const COLUMNS = [
  { header: 'Requirement ID', key: 'clauseId', width: 16 },
  { header: 'Requirement / Question', key: 'title', width: 60, wrap: true },
  { header: 'Compliance Status', key: 'complianceStatus', width: 22 },
  { header: 'Review Flag', key: 'reviewFlag', width: 20 },
  { header: 'Confidence %', key: 'confidence', width: 14 },
  { header: 'Reason / Remark', key: 'content', width: 80, wrap: true },
  { header: 'Merged From', key: 'mergedFrom', width: 22 },
  { header: 'Reviewed By', key: 'reviewedBy', width: 18 },
  { header: 'Reviewed At', key: 'reviewedAt', width: 20 }
];

function styleHeader(sheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
  header.alignment = { vertical: 'middle' };
  header.height = 22;
}

function buildComplianceSheet(workbook, proposal) {
  const sheet = workbook.addWorksheet('Compliance');
  sheet.columns = COLUMNS.map(({ header, key, width }) => ({ header, key, width }));

  proposal.sections.forEach((s) => {
    const row = sheet.addRow({
      clauseId: s.clauseId,
      title: s.title,
      complianceStatus: s.complianceStatus,
      reviewFlag: s.reviewFlag,
      confidence: s.confidence,
      content: s.content,
      mergedFrom: s.isMerged ? (s.mergedFrom || []).join(', ') : '',
      reviewedBy: s.reviewedBy || '',
      reviewedAt: s.reviewedAt ? new Date(s.reviewedAt).toLocaleString() : ''
    });

    row.alignment = { vertical: 'top', wrapText: true };
    row.getCell('confidence').numFmt = '0"%"';

    const fill = STATUS_FILL[s.complianceStatus];
    if (fill) {
      row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
      });
    }
  });

  styleHeader(sheet);
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: 'A1', to: { row: 1, column: COLUMNS.length } };

  return sheet;
}

function buildSummarySheet(workbook, proposal) {
  const sheet = workbook.addWorksheet('Summary');
  sheet.columns = [
    { header: 'Field', key: 'field', width: 28 },
    { header: 'Value', key: 'value', width: 60 }
  ];

  const counts = COMPLIANCE_STATUSES.map((status) => ({
    field: status,
    value: proposal.sections.filter((s) => s.complianceStatus === status).length
  }));

  [
    { field: 'Proposal', value: proposal.title },
    { field: 'Client / Organisation', value: proposal.org },
    { field: 'Deadline', value: proposal.deadline ? new Date(proposal.deadline).toLocaleDateString() : '—' },
    { field: 'Status', value: proposal.status },
    { field: 'Overall confidence', value: `${proposal.overallConfidence}%` },
    { field: 'Total requirements', value: proposal.sections.length },
    { field: '', value: '' },
    ...counts,
    { field: '', value: '' },
    { field: 'Must Review', value: proposal.sections.filter((s) => s.reviewFlag === 'Must Review').length },
    { field: 'Exported', value: new Date().toLocaleString() }
  ].forEach((r) => sheet.addRow(r));

  styleHeader(sheet);
  return sheet;
}

async function buildProposalXlsx(proposal) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RFP Proposal Automation';
  workbook.created = new Date();

  buildComplianceSheet(workbook, proposal);
  buildSummarySheet(workbook, proposal);

  // writeBuffer resolves to an ArrayBuffer-like value; the controller sends a Buffer.
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

module.exports = { buildProposalXlsx };
