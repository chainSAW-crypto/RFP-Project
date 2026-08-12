/**
 * Adapts the Power Automate flow's output JSON into the section shape
 * models/Proposal.js expects (same contract aiClient.generateDraft mocks —
 * see services/aiClient.js). The exact key names the flow uses aren't known
 * yet, so this reads several plausible aliases per field; tighten the
 * `firstDefined(...)` lists once a real sample output file is available.
 */

function firstDefined(...values) {
  return values.find((v) => v !== undefined && v !== null && v !== '');
}

function mapFlowResultToSections(resultJson) {
  const rows = Array.isArray(resultJson) ? resultJson : resultJson?.sections || resultJson?.results || [];

  return rows.map((r) => {
    const confidence = Number(firstDefined(r.confidence, r.matchConfidence, r.match_confidence, 0)) || 0;
    const source = firstDefined(r.source, r.matchSource, r.match_source, '');
    const unmatched = confidence === 0 || /unmatched/i.test(source || '');

    return {
      clauseId: firstDefined(r.clauseId, r.clause_id, r.id, '—'),
      title: firstDefined(r.title, r.question, r.requirementTitle, ''),
      rfpReq: firstDefined(r.rfpReq, r.requirement, r.rfp_requirement, ''),
      response: firstDefined(r.response, r.answer, 'Partial'),
      content: firstDefined(r.content, r.responseText, r.response_text, r.answerText, ''),
      confidence,
      status: unmatched ? 'flagged' : confidence >= 85 ? 'auto' : 'review',
      source: source || '',
      sourceDoc: firstDefined(r.sourceDoc, r.source_doc, ''),
      sourceUrl: firstDefined(r.sourceUrl, r.source_url, ''),
      sourcePage: Number(firstDefined(r.sourcePage, r.source_page, 0)) || 0
    };
  });
}

module.exports = { mapFlowResultToSections };
