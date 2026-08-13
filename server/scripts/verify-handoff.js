/**
 * End-to-end verification of the OneDrive handoff pipeline.
 *
 *   npm run verify
 *
 * Boots the real Express app on an ephemeral port against a throwaway in-memory
 * database and drives it over HTTP, so routes, middleware and validation are all
 * exercised for real. Touches neither your app.db nor OneDrive/Power Automate,
 * and needs nothing running.
 */
// In-memory database — set before config/env is first required.
process.env.SQLITE_PATH = ':memory:';
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PROJECT = path.join(ROOT, '..');
const FIXTURE = path.join(ROOT, 'src/fixtures/sampleFlowResult.json');
const XLSX = path.join(PROJECT, 'Sample Data/Sample Data/Sectona Specs/SectonaSpecs.xlsx');

let pass = 0;
let fail = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    pass += 1;
    console.log(`  ok   ${name}`);
  } else {
    fail += 1;
    failures.push(name);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

async function main() {
  const connectDB = require('../src/config/db');
  connectDB();

  const app = require('../src/app');
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;

  const json = (r) => r.json();
  const post = (url, body) =>
    fetch(`${base}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  const patch = (url, body) =>
    fetch(`${base}${url}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

  async function uploadFile(filePath, org) {
    const form = new FormData();
    form.append('org', org);
    form.append('rfpFile', new Blob([fs.readFileSync(filePath)]), path.basename(filePath));
    return fetch(`${base}/rfps`, { method: 'POST', body: form }).then(json);
  }

  // ---------------------------------------------------------------- upload ---
  section('1. Upload parks the proposal awaiting handoff (no processing)');
  const pdfSource = ['abc.pdf', 'pdfrfp.pdf', 'Print RFP.pdf']
    .map((f) => path.join(PROJECT, f))
    .find((f) => fs.existsSync(f));

  let proposal = await uploadFile(pdfSource, 'Verify Corp');
  check('created with stage awaiting_handoff', proposal.stage === 'awaiting_handoff', proposal.stage);
  check('no sections imported yet', (proposal.sections || []).length === 0);
  check('job.state is awaiting_handoff', proposal.job?.state === 'awaiting_handoff', proposal.job?.state);
  const id = proposal._id;

  // ------------------------------------------------------------ xlsx -> pdf ---
  section('2. An .xlsx upload is converted to PDF for the flow');
  if (fs.existsSync(XLSX)) {
    const converted = await uploadFile(XLSX, 'Verify Excel');
    check('handoffPdfPath points at a .pdf', /\.pdf$/i.test(converted.handoffPdfPath || ''), converted.handoffPdfPath);
    check('handoffFileName is the .pdf name', /\.pdf$/i.test(converted.handoffFileName || ''), converted.handoffFileName);
    const onDisk = path.join(ROOT, converted.handoffPdfPath || '');
    check('converted PDF exists on disk', fs.existsSync(onDisk));
    if (fs.existsSync(onDisk)) {
      const head = fs.readFileSync(onDisk).subarray(0, 5).toString();
      check('converted file is a real PDF', head === '%PDF-', head);
    }

    const cForm = new FormData();
    cForm.append('file', new Blob([fs.readFileSync(XLSX)]), 'SectonaSpecs.xlsx');
    const cRes = await fetch(`${base}/convert/xlsx-to-pdf`, { method: 'POST', body: cForm });
    const cBuf = Buffer.from(await cRes.arrayBuffer());
    check('standalone converter returns a PDF', cRes.ok && cBuf.subarray(0, 5).toString() === '%PDF-');
  } else {
    console.log('  skip  SectonaSpecs.xlsx not found');
  }

  // ---------------------------------------------------------------- handoff ---
  section('3. Handoff confirmation stamps a server-side timestamp');
  const confirmed = await post(`/proposals/${id}/handoff-confirmed`).then(json);
  check('stage is awaiting_results', confirmed.stage === 'awaiting_results', confirmed.stage);
  check('handoffConfirmedAt set', !!confirmed.handoffConfirmedAt);

  // ----------------------------------------------------------------- import ---
  section('4. Importing the flow result maps every field');
  const fixture = fs.readFileSync(FIXTURE, 'utf8');
  const imported = await post(`/proposals/${id}/import`, { json: fixture }).then(json);
  const rows = JSON.parse(fixture);
  check(`imported all ${rows.length} rows`, imported.imported === rows.length, String(imported.imported));

  const s0 = imported.proposal.sections[0];
  check('confidence 0.93 -> 93 (0-1 float converted)', s0.confidence === 93, String(s0.confidence));
  check('compliance status stored verbatim', s0.complianceStatus === 'Compliant', s0.complianceStatus);
  check('reason trimmed', s0.content === s0.content.trim() && !s0.content.endsWith(' '));
  check('response derived from compliance', s0.response === 'Yes', s0.response);
  check('status derived from review flag', s0.status === 'auto', s0.status);
  const flagged = imported.proposal.sections.find((s) => s.reviewFlag === 'Must Review');
  check('Must Review maps to flagged', flagged?.status === 'flagged', flagged?.status);
  check('overallConfidence recomputed', imported.proposal.overallConfidence > 0, String(imported.proposal.overallConfidence));
  check('stage moved to flagged', imported.proposal.stage === 'flagged', imported.proposal.stage);

  // --------------------------------------------------------- lenient parsing ---
  section('5. The result parser tolerates real-world mess');
  const lenient = [
    ['leading "[," (the real-world case)', `[,${fixture.trim().slice(1)}`, true],
    ['```json fences', '```json\n' + fixture + '\n```', true],
    ['trailing comma', fixture.trim().replace(/\]$/, ',]'), true],
    ['conversational preamble', `Here is the output:\n${fixture}\nthanks`, true],
    ['wrapped in {results:[…]}', JSON.stringify({ results: rows }), true],
    ['bare object', '{"runId":1,"ok":true}', false],
    ['empty array', '[]', false],
    ['not json at all', 'not json at all', false]
  ];
  for (const [label, payload, shouldPass] of lenient) {
    const res = await post(`/proposals/${id}/import`, { json: payload });
    check(`${label} -> ${shouldPass ? '200' : '400'}`, res.ok === shouldPass, `got ${res.status}`);
    if (!shouldPass) {
      const body = await res.json();
      check(`  …with a usable message`, typeof body.message === 'string' && body.message.length > 20);
    }
  }

  section('6. A large result file clears the express.json body limit');
  const big = [];
  while (big.length < 300) big.push(...rows);
  const bigRes = await post(`/proposals/${id}/import`, { json: JSON.stringify(big.slice(0, 300)) });
  check(`300 rows (~${Math.round(JSON.stringify(big.slice(0, 300)).length / 1024)}KB) accepted`, bigRes.ok, `status ${bigRes.status}`);

  // restore the clean fixture for the remaining checks
  let current = (await post(`/proposals/${id}/import`, { json: fixture }).then(json)).proposal;

  // ------------------------------------------------------------------ patch ---
  section('7. Section PATCH validates and re-derives');
  const target = current.sections[0];
  const bad = await patch(`/proposals/${id}/sections/${target._id}`, { complianceStatus: 'Maybe' });
  check('bogus complianceStatus -> 400 (not 500)', bad.status === 400, `status ${bad.status}`);
  check('  …names the valid values', (await bad.json()).message.includes('Compliant'));

  const emptyTitle = await patch(`/proposals/${id}/sections/${target._id}`, { title: '   ' });
  check('empty requirement text -> 400', emptyTitle.status === 400, `status ${emptyTitle.status}`);

  const patched = await patch(`/proposals/${id}/sections/${target._id}`, {
    complianceStatus: 'Non-Compliant',
    reviewFlag: 'Must Review',
    confidence: 250,
    content: 'edited reason'
  }).then(json);
  const p0 = patched.sections.find((s) => String(s._id) === String(target._id));
  check('response re-derived to No', p0.response === 'No', p0.response);
  check('status re-derived to flagged', p0.status === 'flagged', p0.status);
  check('confidence clamped to 100', p0.confidence === 100, String(p0.confidence));
  check('reviewedBy stamped', !!p0.reviewedBy);

  // ------------------------------------------------------------------- race ---
  section('8. Concurrent edits to different rows both survive');
  const [rowA, rowB] = [current.sections[1], current.sections[2]];
  await Promise.all([
    patch(`/proposals/${id}/sections/${rowA._id}`, { content: 'CONCURRENT-A' }),
    patch(`/proposals/${id}/sections/${rowB._id}`, { content: 'CONCURRENT-B' })
  ]);
  const after = await fetch(`${base}/proposals/${id}`).then(json);
  const gotA = after.sections.find((s) => String(s._id) === String(rowA._id))?.content;
  const gotB = after.sections.find((s) => String(s._id) === String(rowB._id))?.content;
  check('both concurrent edits persisted (no lost update)', gotA === 'CONCURRENT-A' && gotB === 'CONCURRENT-B', `${gotA} / ${gotB}`);

  // ------------------------------------------------------------------ merge ---
  section('9. Merge combines rows and defers the verdict to a human');
  const before = await fetch(`${base}/proposals/${id}`).then(json);
  const [m1, m2] = [before.sections[0], before.sections[2]];
  const mergeRes = await post(`/proposals/${id}/sections/merge`, { sectionIds: [m1._id, m2._id] }).then(json);
  const merged = mergeRes.proposal.sections.find((s) => String(s._id) === String(mergeRes.mergedSectionId));
  check('merged row exists', !!merged);
  check('sits at the first source position', String(mergeRes.proposal.sections[0]._id) === String(mergeRes.mergedSectionId));
  check('status is Needs Decision', merged.complianceStatus === 'Needs Decision', merged.complianceStatus);
  check('flagged Must Review', merged.reviewFlag === 'Must Review', merged.reviewFlag);
  check('questions joined', merged.title.includes(m1.title) && merged.title.includes(m2.title));
  check('reasons consolidated', merged.content.includes('\n\n') || merged.content.length > 0);
  check('isMerged / mergedFrom recorded', merged.isMerged === true && merged.mergedFrom.length === 2, JSON.stringify(merged.mergedFrom));
  check('confidence is the lowest of the sources', merged.confidence === Math.min(m1.confidence, m2.confidence), String(merged.confidence));
  check('source rows removed', mergeRes.proposal.sections.length === before.sections.length - 1);

  const editMerged = await patch(`/proposals/${id}/sections/${merged._id}`, {
    complianceStatus: 'Compliant',
    title: 'human-edited merged requirement'
  }).then(json);
  const em = editMerged.sections.find((s) => String(s._id) === String(merged._id));
  check('merged row stays fully editable', em.complianceStatus === 'Compliant' && em.title === 'human-edited merged requirement');

  const tooFew = await post(`/proposals/${id}/sections/merge`, { sectionIds: [m1._id] });
  check('merging one row -> 400', tooFew.status === 400, `status ${tooFew.status}`);

  // ----------------------------------------------------------------- delete ---
  section('10. Delete and bulk-delete recompute rollups');
  const pre = await fetch(`${base}/proposals/${id}`).then(json);
  const afterDelete = await fetch(`${base}/proposals/${id}/sections/${pre.sections[0]._id}`, { method: 'DELETE' }).then(json);
  check('one row removed', afterDelete.sections.length === pre.sections.length - 1);

  const ids = afterDelete.sections.slice(0, 3).map((s) => s._id);
  const afterBulk = await post(`/proposals/${id}/sections/bulk-delete`, { sectionIds: ids }).then(json);
  check('three more rows removed', afterBulk.sections.length === afterDelete.sections.length - 3);
  const expectedConf = Math.round(
    afterBulk.sections.reduce((sum, s) => sum + s.confidence, 0) / afterBulk.sections.length
  );
  check('overallConfidence recomputed', afterBulk.overallConfidence === expectedConf, `${afterBulk.overallConfidence} vs ${expectedConf}`);
  check('empty bulk-delete -> 400', (await post(`/proposals/${id}/sections/bulk-delete`, { sectionIds: [] })).status === 400);

  // ---------------------------------------------------------------- exports ---
  section('11. Exports produce real files with safe filenames');
  const odd = await uploadFile(pdfSource, 'Quote"Slash/Co');
  await post(`/proposals/${odd._id}/import`, { json: fixture });

  const xlsxRes = await fetch(`${base}/proposals/${odd._id}/export/xlsx`);
  const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
  check('xlsx export is a zip/xlsx', xlsxBuf.subarray(0, 2).toString() === 'PK', xlsxBuf.subarray(0, 2).toString());
  const disp = xlsxRes.headers.get('content-disposition') || '';
  check('Content-Disposition sanitised', !disp.includes('"Slash/'), disp);

  const docxRes = await fetch(`${base}/proposals/${odd._id}/export`);
  check('legacy docx export still works', docxRes.ok && Buffer.from(await docxRes.arrayBuffer()).subarray(0, 2).toString() === 'PK');

  // ----------------------------------------------------------------- config ---
  section('12. Handoff config endpoint');
  const cfg = await fetch(`${base}/config/handoff`).then(json);
  check('returns the four handoff keys', ['inputFolderUrl', 'outputFolderUrl', 'inputFolderName', 'minWaitMinutes'].every((k) => k in cfg));
  check('reports whether Entra sign-in is configured', typeof cfg.entra?.configured === 'boolean');
  // tenantId and clientId are deliberately public: a SPA is a public client, so
  // its client ID is not a credential and there is no client secret to protect.
  // This guard used to reject `tenantId` outright, back when the design had no
  // app registration at all — what it was really defending is this endpoint
  // being unauthenticated, so it now names the things that would actually be a
  // breach if they appeared here.
  check('leaks no secrets', !JSON.stringify(cfg).match(/secret|password|privateKey|jwt|Bearer/i));

  // ----------------------------------------------------------------- delete ---
  section('13. Deleting a proposal removes its rows and its uploaded file');
  const doomed = await uploadFile(pdfSource, 'Delete Me Ltd');
  await post(`/proposals/${doomed._id}/import`, { json: fixture });
  const uploadOnDisk = path.join(ROOT, doomed.rfpFilePath);
  check('uploaded file is on disk before delete', fs.existsSync(uploadOnDisk));

  const delRes = await fetch(`${base}/proposals/${doomed._id}`, { method: 'DELETE' });
  check('DELETE returns 200', delRes.ok, `status ${delRes.status}`);
  check('  …and reports what went', (await delRes.json()).deleted === true);
  check('proposal is gone', (await fetch(`${base}/proposals/${doomed._id}`)).status === 404);
  check('gone from the list', !(await fetch(`${base}/proposals`).then(json)).some((p) => p._id === doomed._id));
  check('uploaded file removed from disk', !fs.existsSync(uploadOnDisk));
  // Straight at the table: the flag queue JOINs on proposals, so it would hide
  // orphaned sections rather than prove the FK cascade actually fired.
  const orphans = require('../src/config/db')
    .getDb()
    .prepare('SELECT COUNT(*) AS n FROM sections WHERE proposalId = ?')
    .get(doomed._id).n;
  check('its requirement rows cascaded away', orphans === 0, `${orphans} left`);
  check('deleting again -> 404', (await fetch(`${base}/proposals/${doomed._id}`, { method: 'DELETE' })).status === 404);
  check('unknown id -> 404', (await fetch(`${base}/proposals/nope`, { method: 'DELETE' })).status === 404);
  check('other proposals untouched', !!(await fetch(`${base}/proposals/${id}`).then(json))._id);

  // ------------------------------------------------------------------- done ---
  await new Promise((r) => server.close(r));
  require('../src/config/db').closeDB();

  console.log(`\n${'='.repeat(52)}`);
  console.log(`${pass} passed, ${fail} failed`);
  if (fail) {
    console.log('\nFailures:');
    failures.forEach((f) => console.log(`  - ${f}`));
  }
  process.exit(fail ? 1 : 0);
}

main().catch((err) => {
  console.error('\nVerification crashed:', err);
  process.exit(1);
});
