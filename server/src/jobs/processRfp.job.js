const fs = require('fs');
const Proposal = require('../models/Proposal');
const aiClient = require('../services/aiClient');
const oneDrive = require('../services/oneDrive.service');
const { mapFlowResultToSections } = require('./mapFlowResult');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Orchestrates extract -> match -> generate for a single proposal, updating
 * job status in Mongo at each step so the frontend can poll
 * GET /api/proposals/:id and show live progress — same shape whether the
 * steps below run the mock aiClient or the real OneDrive/Power Automate
 * round trip below.
 */
async function processRfp(proposalId, file) {
  const proposal = await Proposal.findById(proposalId);
  if (!proposal) throw new Error(`Proposal ${proposalId} not found for processing`);

  try {
    const generated = oneDrive.isGraphConfigured
      ? await runOneDriveFlow(proposal, file)
      : await runMockPipeline(proposal, file);

    const flaggedCount = generated.filter((s) => s.status === 'flagged').length;
    const avgConfidence = Math.round(
      generated.reduce((sum, s) => sum + (s.confidence || 0), 0) / (generated.length || 1)
    );

    proposal.sections = generated;
    proposal.historicalMatchCount = generated.filter((s) => /hist/i.test(s.source || '')).length;
    proposal.overallConfidence = avgConfidence;
    proposal.stage = flaggedCount > 0 ? 'flagged' : 'review';
    proposal.status = flaggedCount > 0 ? 'Needs Review' : 'In Review';
    proposal.reviewer = 'Unassigned';
    proposal.job = { state: 'done', progress: 100, message: 'Draft ready for review.' };
    await proposal.save();
  } catch (err) {
    proposal.job = { state: 'failed', progress: 0, message: err.message };
    await proposal.save();
    throw err;
  }
}

async function runMockPipeline(proposal, file) {
  proposal.job = { state: 'extracting', progress: 10, message: 'Parsing RFP document…' };
  await proposal.save();
  await wait(400);
  const { sections: extracted } = await aiClient.extractRequirements(file);

  proposal.job = { state: 'matching', progress: 40, message: 'Matching against Specs & history…' };
  await proposal.save();
  await wait(400);
  const matched = await aiClient.matchRequirements(extracted);

  proposal.job = { state: 'generating', progress: 75, message: 'Drafting section responses…' };
  await proposal.save();
  await wait(400);
  return aiClient.generateDraft(matched);
}

async function runOneDriveFlow(proposal, file) {
  proposal.job = { state: 'extracting', progress: 10, message: 'Uploading RFP to processing pipeline…' };
  await proposal.save();

  const proposalId = String(proposal._id);
  const buffer = fs.readFileSync(file.path);
  const uploadName = `${proposalId}-${file.originalname}`;
  const uploadedAt = new Date();
  await oneDrive.uploadRfpToOneDrive(uploadName, buffer);

  proposal.job = { state: 'matching', progress: 40, message: 'Waiting on automated processing to finish…' };
  await proposal.save();
  const resultJson = await oneDrive.pollForResultJson(proposalId, { since: uploadedAt });

  proposal.job = { state: 'generating', progress: 85, message: 'Formatting results…' };
  await proposal.save();
  return mapFlowResultToSections(resultJson);
}

module.exports = { processRfp };
