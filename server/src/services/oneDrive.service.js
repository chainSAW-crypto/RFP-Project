const axios = require('axios');
const { graph } = require('../config/env');
const { getAccessToken } = require('./graphAuth.service');

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';

const isGraphConfigured = Boolean(
  graph.tenantId && graph.clientId && graph.clientSecret && graph.inputFolderLink && graph.outputFolderLink
);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function authHeaders() {
  const token = await getAccessToken();
  return { Authorization: `Bearer ${token}` };
}

/**
 * Turns a OneDrive/SharePoint "share" URL (the kind you get from the "Copy
 * link" button) into the Graph-flavoured shareId used by /shares/{id}.
 * https://learn.microsoft.com/en-us/graph/api/shares-get
 */
function encodeShareUrl(url) {
  const base64 = Buffer.from(url, 'utf8').toString('base64');
  const base64Url = base64.replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  return `u!${base64Url}`;
}

/**
 * Resolves a sharing link to the {driveId, itemId} pair every other Graph
 * call in this file needs. Memoized per link since the folders don't move.
 */
const resolvedFolders = new Map(); // link -> Promise<{ driveId, itemId }>

async function resolveShareLink(link) {
  if (!resolvedFolders.has(link)) {
    resolvedFolders.set(
      link,
      (async () => {
        const headers = await authHeaders();
        const shareId = encodeShareUrl(link);
        const { data } = await axios.get(`${GRAPH_BASE}/shares/${shareId}/driveItem`, { headers });
        return { driveId: data.parentReference.driveId, itemId: data.id };
      })()
    );
  }
  return resolvedFolders.get(link);
}

const getInputFolderRef = () => resolveShareLink(graph.inputFolderLink);
const getOutputFolderRef = () => resolveShareLink(graph.outputFolderLink);

/**
 * Simple (non-resumable) upload — fine for RFP PDFs under ~4MB, which is the
 * Graph API limit for this endpoint. If larger files start showing up,
 * swap this for an upload session (POST .../createUploadSession).
 */
async function uploadFile(driveId, folderItemId, filename, buffer, contentType = 'application/octet-stream') {
  const headers = await authHeaders();
  const url = `${GRAPH_BASE}/drives/${driveId}/items/${folderItemId}:/${encodeURIComponent(filename)}:/content`;
  const { data } = await axios.put(url, buffer, { headers: { ...headers, 'Content-Type': contentType } });
  return data;
}

async function uploadRfpToOneDrive(filename, buffer, contentType = 'application/pdf') {
  const { driveId, itemId } = await getInputFolderRef();
  return uploadFile(driveId, itemId, filename, buffer, contentType);
}

async function listChildren(driveId, folderItemId) {
  const headers = await authHeaders();
  const url = `${GRAPH_BASE}/drives/${driveId}/items/${folderItemId}/children?$orderby=createdDateTime desc&$top=50`;
  const { data } = await axios.get(url, { headers });
  return data.value;
}

async function downloadFileContent(driveId, itemId) {
  const headers = await authHeaders();
  const url = `${GRAPH_BASE}/drives/${driveId}/items/${itemId}/content`;
  const { data } = await axios.get(url, { headers, responseType: 'json' });
  return data;
}

/**
 * Polls the output folder until a result JSON shows up for this proposal.
 * Prefers a filename containing the proposalId (best — ask the flow owner
 * to keep the id in the output name if possible); falls back to "newest
 * .json created since we uploaded" if the flow names files some other way.
 */
async function pollForResultJson(proposalId, { intervalMs = 15_000, timeoutMs = 10 * 60_000, since = new Date() } = {}) {
  const { driveId, itemId } = await getOutputFolderRef();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const children = await listChildren(driveId, itemId);
    const match =
      children.find((c) => c.name?.endsWith('.json') && c.name.includes(String(proposalId))) ||
      children.find((c) => c.name?.endsWith('.json') && new Date(c.createdDateTime) > since);

    if (match) return downloadFileContent(driveId, match.id);
    await wait(intervalMs);
  }

  throw new Error(`Timed out waiting for result JSON for proposal ${proposalId}`);
}

module.exports = { isGraphConfigured, uploadRfpToOneDrive, pollForResultJson };
