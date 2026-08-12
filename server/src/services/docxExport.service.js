const { Document, Packer, Paragraph, HeadingLevel, Table, TableRow, TableCell, TextRun, WidthType } = require('docx');

function cell(text, opts = {}) {
  return new TableCell({
    children: [new Paragraph({ children: [new TextRun({ text: String(text ?? ''), bold: !!opts.bold })] })],
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined
  });
}

function headerRow() {
  return new TableRow({
    children: ['#', 'Questionnaire', 'Response', 'Detailed Remark', 'Source'].map((h) => cell(h, { bold: true }))
  });
}

function sectionRow(section) {
  return new TableRow({
    children: [
      cell(section.clauseId),
      cell(section.title),
      cell(section.response),
      cell(section.content),
      cell(section.sourceDoc || 'N/A')
    ]
  });
}

/**
 * Builds a .docx buffer from a Proposal document. Runs entirely on data
 * already stored in Mongo — has nothing to do with the AI seam.
 */
async function buildProposalDocx(proposal) {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: proposal.title, heading: HeadingLevel.TITLE }),
          new Paragraph({ text: proposal.org, heading: HeadingLevel.HEADING_2 }),
          new Paragraph({ text: ' ' }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow(), ...proposal.sections.map(sectionRow)]
          })
        ]
      }
    ]
  });

  return Packer.toBuffer(doc);
}

module.exports = { buildProposalDocx };
