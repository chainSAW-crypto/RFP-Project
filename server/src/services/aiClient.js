const axios = require('axios');
const { aiServiceUrl } = require('../config/env');

/**
 * Single seam between this Node app and the AI logic. Every function here
 * returns the same shape whether it's served by the mock below or by the
 * real Python service later — nothing outside this file should change when
 * AI_SERVICE_URL is set.
 *
 * Contract:
 *   extractRequirements(file)              -> { sections: [{ clauseId, title, rfpReq }] }
 *   matchRequirements(sections)            -> sections[] + { source, confidence }
 *   generateDraft(sections)                -> sections[] + { content, response, status }
 */

const useMock = !aiServiceUrl;

async function extractRequirements(file) {
  if (!useMock) {
    const { data } = await axios.post(`${aiServiceUrl}/extract`, { fileName: file.originalname });
    return data;
  }
  return mockExtract(file);
}

async function matchRequirements(sections) {
  if (!useMock) {
    const { data } = await axios.post(`${aiServiceUrl}/match`, { sections });
    return data.sections;
  }
  return mockMatch(sections);
}

async function generateDraft(sections) {
  if (!useMock) {
    const { data } = await axios.post(`${aiServiceUrl}/generate`, { sections });
    return data.sections;
  }
  return mockGenerate(sections);
}

/* ---------------------------------------------------------------------
   Mock implementation — deterministic canned data so the rest of the
   MERN stack (jobs, controllers, frontend) can be built and tested end
   to end before the real Python AI service exists.
--------------------------------------------------------------------- */

const MOCK_REQUIREMENTS = [
  { clauseId: '3.1', title: 'Does the solution support automated asset & account discovery?', rfpReq: 'Automated continuous discovery and onboarding of privileged accounts across on-premises, cloud (AWS, Azure, GCP), and hybrid environments.' },
  { clauseId: '3.2', title: 'Is browser-based privileged session management supported?', rfpReq: 'Browser-based RDP, SSH, and database session access without client-side agent installation. Sessions must be video-recorded and tamper-proof.' },
  { clauseId: '3.3', title: 'Does the solution include an enterprise password vault?', rfpReq: 'Enterprise password vault supporting AES-256 encryption, automated rotation, SSH key management, and cloud access key vaulting.' },
  { clauseId: '3.4', title: 'Is Multi-Factor Authentication enforced for privileged access?', rfpReq: 'MFA must be enforced for all privileged access, supporting hardware tokens, mobile push, RADIUS, and major IdPs.' },
  { clauseId: '3.7', title: 'Does the solution support deception technology / honeypots?', rfpReq: 'Integrated deception technology with honeypot creation and automated alert generation when honeypot accounts are accessed.' }
];

function mockExtract(file) {
  return { sections: MOCK_REQUIREMENTS.map((r) => ({ ...r })) };
}

function mockMatch(sections) {
  return sections.map((s, i) => {
    const unmatched = /deception|honeypot|quantum/i.test(s.title);
    return {
      ...s,
      source: unmatched ? 'UNMATCHED' : i % 2 === 0 ? 'SectonaSpecs' : 'SectonaSpecs+History',
      confidence: unmatched ? 0 : 72 + ((i * 7) % 20)
    };
  });
}

function mockGenerate(sections) {
  return sections.map((s) => {
    if (s.source === 'UNMATCHED') {
      return {
        ...s,
        response: 'No',
        status: 'flagged',
        content:
          'Capability not found in product specifications, master proposal repository, historical proposals, or approved Q&A sources. This requirement requires manual review and escalation to the product team.',
        sourceDoc: '',
        sourceUrl: 'N/A',
        sourcePage: 0
      };
    }
    return {
      ...s,
      response: 'Yes',
      status: s.confidence >= 85 ? 'auto' : 'review',
      content: `Sectona addresses "${s.title.replace(/\?$/, '')}" per SectonaSpecs v5.4 — mock content, replace once the AI service is wired in.`,
      sourceDoc: 'SectonaSpecs_v5.4.pdf',
      sourceUrl: 'https://sectona.com/docs/overview',
      sourcePage: 10
    };
  });
}

module.exports = { extractRequirements, matchRequirements, generateDraft };
