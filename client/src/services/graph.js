/**
 * The thin slice of Microsoft Graph this app needs: resolve the shared results
 * folder from its "Copy link" URL, look for one named file inside it, download
 * it. Nothing here writes.
 *
 * Every call runs with a delegated token, so Graph enforces exactly the access
 * the signed-in user already has — a 404 from here genuinely means "not there,
 * or not shared with you", never "the app lacks a grant".
 */

const GRAPH = 'https://graph.microsoft.com/v1.0';

/** UTF-8 safe base64 — btoa alone throws on any non-Latin1 character. */
function base64Utf8(input) {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Graph addresses a sharing link as `u!` + unpadded base64url of the whole URL,
 * query string included — the `?e=` token is part of what identifies the share,
 * so trimming it breaks the lookup.
 */
export function encodeSharingUrl(url) {
  const encoded = base64Utf8(String(url).trim())
    .replace(/=+$/, '')
    .replace(/\//g, '_')
    .replace(/\+/g, '-');
  return `u!${encoded}`;
}

export class GraphError extends Error {
  constructor(message, { status = 0, code = '' } = {}) {
    super(message);
    this.name = 'GraphError';
    this.status = status;
    this.code = code;
  }
}

async function graphFetch(token, path, { allow404 = false } = {}) {
  let response;
  try {
    response = await fetch(`${GRAPH}${path}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
  } catch (err) {
    // fetch only rejects on network failure — offline, DNS, blocked by a proxy.
    throw new GraphError(`Could not reach Microsoft Graph: ${err.message}`, { code: 'network' });
  }

  if (response.status === 404 && allow404) return null;

  if (!response.ok) {
    let code = '';
    let message = `Graph returned ${response.status}`;
    try {
      const body = await response.json();
      code = body?.error?.code || '';
      message = body?.error?.message || message;
    } catch {
      /* non-JSON error body — the status alone will have to do */
    }
    throw new GraphError(message, { status: response.status, code });
  }

  return response.json();
}

/**
 * Turns the ONEDRIVE_OUTPUT_FOLDER_URL share link into stable { driveId, itemId }
 * coordinates. Worth doing once and caching: the share link is long, and
 * addressing the drive item directly afterwards avoids re-resolving on every poll.
 */
export async function resolveSharedFolder(token, shareUrl) {
  const item = await graphFetch(
    token,
    `/shares/${encodeSharingUrl(shareUrl)}/driveItem?$select=id,name,parentReference,folder`
  );

  const driveId = item?.parentReference?.driveId;
  if (!driveId || !item?.id) {
    throw new GraphError('That share link did not resolve to a folder in OneDrive.', { code: 'unresolvable' });
  }
  if (!item.folder) {
    throw new GraphError('That share link points at a file, not a folder.', { code: 'notAFolder' });
  }

  return { driveId, itemId: item.id, name: item.name || '' };
}

/**
 * Looks up one child by name via path addressing rather than listing the folder.
 * One request instead of paging through everything the flow has ever written,
 * and a plain 404 is the "not ready yet" signal.
 */
export async function getChildByName(token, driveId, folderId, name) {
  const path = `/drives/${driveId}/items/${folderId}:/${encodeURIComponent(name)}`;
  return graphFetch(token, path, { allow404: true });
}

/**
 * Downloads a driveItem's contents as text.
 *
 * Prefers the pre-authenticated @microsoft.graph.downloadUrl and sends *no*
 * Authorization header with it — that URL carries its own credential, and adding
 * a header turns the request into a CORS preflight the storage host rejects.
 */
export async function downloadItemText(token, item) {
  const preAuth = item?.['@microsoft.graph.downloadUrl'];

  if (preAuth) {
    const response = await fetch(preAuth);
    if (response.ok) return response.text();
    // Pre-auth URLs are short-lived; fall through to the authenticated route
    // rather than failing a poll that was otherwise about to succeed.
  }

  const driveId = item?.parentReference?.driveId;
  if (!driveId || !item?.id) {
    throw new GraphError('That result file could not be downloaded.', { code: 'noDownloadUrl' });
  }

  const response = await fetch(`${GRAPH}/drives/${driveId}/items/${item.id}/content`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) {
    throw new GraphError(`Could not download the result file (${response.status})`, { status: response.status });
  }
  return response.text();
}

/** Signed-in user's display name/email, for the topbar. */
export async function getMe(token) {
  return graphFetch(token, '/me?$select=displayName,mail,userPrincipalName');
}
