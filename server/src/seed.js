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

async function seed() {
  await connectDB();

  await Promise.all([Proposal.deleteMany({}), MasterProposal.deleteMany({}), QaEntry.deleteMany({})]);

  await Proposal.create([
    {
      title: 'PAM Solution Procurement',
      org: 'BFSI Enterprise Client',
      deadline: new Date('2026-06-02'),
      overallConfidence: 71,
      status: 'In Review',
      stage: 'review',
      reviewer: 'Saee H.',
      historicalMatchCount: 3,
      sections: [
        {
          clauseId: '3.2',
          title: 'Is browser-based privileged session management supported?',
          rfpReq: 'Browser-based RDP, SSH, and database session access without client-side agent installation.',
          response: 'Yes',
          content: 'Sectona provides browser-based RDP/SSH/database sessions via HTML5 — no plugins or agents required.',
          confidence: 79,
          status: 'review',
          source: 'SectonaSpecs+History',
          sourceDoc: 'SectonaSpecs_v5.4.pdf',
          sourceUrl: 'https://sectona.com/docs/session-manager',
          sourcePage: 24
        },
        {
          clauseId: '3.7',
          title: 'Does the solution support deception technology / honeypots?',
          rfpReq: 'Integrated deception technology with honeypot creation and automated alert generation.',
          response: 'No',
          content: 'Capability not found in product specifications, master proposal repository, historical proposals, or approved Q&A sources.',
          confidence: 0,
          status: 'flagged',
          source: 'UNMATCHED',
          sourceUrl: 'N/A'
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
    }
  ]);

  await MasterProposal.create([
    { name: 'Sectona PAM Enterprise — BFSI', version: 'v3.2', industry: 'Banking & Financial', productLine: 'PAM Core + Vault', owner: 'Rohan M.', isDefault: true },
    { name: 'Sectona PAM — Government & PSU', version: 'v2.8', industry: 'Government / PSU', productLine: 'PAM Core + Governance', owner: 'Saee H.' },
    { name: 'Sectona Legacy PAM v4.x', version: 'v4.1', industry: 'All Industries', productLine: 'PAM Core', owner: 'Saee H.', status: 'archived' }
  ]);

  await QaEntry.create([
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
  ]);

  console.log('[seed] done');
  process.exit(0);
}

seed().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
