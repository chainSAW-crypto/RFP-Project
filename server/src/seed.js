/**
 * Seeds a handful of records mirroring the original HTML prototype's
 * hardcoded arrays, so the frontend has real data to render before any
 * RFPs have been uploaded through the wizard. Run with: npm run seed
 */
require('dotenv').config();
const connectDB = require('./config/db');
const Proposal = require('./models/Proposal');
const MasterProposal = require('./models/MasterProposal');
const QaEntry = require('./models/QaEntry');

function seed() {
  connectDB();

  Proposal.removeAll();
  MasterProposal.removeAll();
  QaEntry.removeAll();

  [
    {
      title: 'PAM Solution Procurement',
      org: 'BFSI Enterprise Client',
      deadline: new Date('2026-06-02'),
      overallConfidence: 47,
      // Consistent with what computeRollups() derives from the sections below:
      // one is Must Review, so the proposal needs review.
      status: 'Needs Review',
      stage: 'flagged',
      reviewer: 'Saee H.',
      historicalMatchCount: 3,
      // response/status are derived from complianceStatus/reviewFlag — see
      // constants/compliance.js. Set consistently here so seeded rows behave
      // exactly like imported ones.
      sections: [
        {
          clauseId: 'R032',
          title: 'The solution shall support browser-based privileged session management.',
          content:
            'Sectona provides browser-based RDP/SSH/database sessions via HTML5 — no plugins or agents required.',
          confidence: 79,
          complianceStatus: 'Compliant',
          reviewFlag: 'Review Recommended',
          response: 'Yes',
          status: 'review',
          source: 'Power Automate flow',
          sourceDoc: 'SectonaSpecs_v5.4.pdf'
        },
        {
          clauseId: 'R037',
          title: 'The solution shall support deception technology and honeypots.',
          content:
            'No documentation found describing integrated deception technology or honeypot creation in the provided files.',
          confidence: 15,
          complianceStatus: 'Insufficient Evidence',
          reviewFlag: 'Must Review',
          response: 'Partial',
          status: 'flagged',
          source: 'Power Automate flow'
        }
      ]
    },
    {
      title: 'Privileged Access Management RFP',
      org: 'Govt. Dept. of IT',
      deadline: new Date('2026-05-01'),
      overallConfidence: 88,
      status: 'Finalised',
      stage: 'finalised',
      reviewer: 'Rohan M.',
      historicalMatchCount: 5
    },
    {
      // Mid-handoff, so the dashboard's resume path has something to exercise.
      title: 'Healthcare PAM Tender',
      org: 'National Health Authority',
      deadline: new Date('2026-07-15'),
      status: 'Awaiting OneDrive Handoff',
      stage: 'awaiting_handoff',
      rfpFileName: 'NHA-PAM-RFP.pdf',
      handoffFileName: 'NHA-PAM-RFP.pdf',
      job: {
        state: 'awaiting_handoff',
        progress: 20,
        message: 'Waiting for the document to be added to the OneDrive folder'
      }
    }
  ].forEach((p) => Proposal.create(p));

  [
    { name: 'Sectona PAM Enterprise — BFSI', version: 'v3.2', industry: 'Banking & Financial', productLine: 'PAM Core + Vault', owner: 'Rohan M.', isDefault: true },
    { name: 'Sectona PAM — Government & PSU', version: 'v2.8', industry: 'Government / PSU', productLine: 'PAM Core + Governance', owner: 'Saee H.' },
    { name: 'Sectona Legacy PAM v4.x', version: 'v4.1', industry: 'All Industries', productLine: 'PAM Core', owner: 'Saee H.', status: 'archived' }
  ].forEach((m) => MasterProposal.create(m));

  [
    {
      question: 'Does Sectona support Just-In-Time (JIT) access?',
      answer: 'Yes. Sectona provides JIT access with multi-level approval workflows and configurable time-bound access windows.',
      category: 'Access Control',
      area: 'PAM Core',
      tags: ['JIT', 'Zero Trust'],
      owner: 'Rohan M.',
      status: 'Approved',
      uses: 12
    },
    {
      question: 'Does Sectona support Kubernetes privileged access?',
      answer: 'Sectona provides PAM for Kubernetes clusters via dynamic secrets and short-lived credentials.',
      category: 'Session Management',
      area: 'Cloud PAM',
      tags: ['Kubernetes', 'K8s'],
      owner: 'Amey P.',
      status: 'Pending'
    }
  ].forEach((q) => QaEntry.create(q));

  console.log('[seed] done');
  process.exit(0);
}

try {
  seed();
} catch (err) {
  console.error('[seed] failed:', err);
  process.exit(1);
}
