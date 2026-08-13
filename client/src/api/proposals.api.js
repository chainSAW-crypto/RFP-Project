import axiosClient from './axiosClient';

export const getProposals = (q) => axiosClient.get('/proposals', { params: { q } }).then((r) => r.data);
export const getProposal = (id) => axiosClient.get(`/proposals/${id}`).then((r) => r.data);
export const getFlags = () => axiosClient.get('/proposals/flags').then((r) => r.data);
/** Removes the proposal, its requirements and its uploaded files. No undo. */
export const deleteProposal = (id) => axiosClient.delete(`/proposals/${id}`).then((r) => r.data);
export const updateSection = (proposalId, sectionId, payload) =>
  axiosClient.patch(`/proposals/${proposalId}/sections/${sectionId}`, payload).then((r) => r.data);
export const deleteSection = (proposalId, sectionId) =>
  axiosClient.delete(`/proposals/${proposalId}/sections/${sectionId}`).then((r) => r.data);
export const bulkDeleteSections = (proposalId, sectionIds) =>
  axiosClient.post(`/proposals/${proposalId}/sections/bulk-delete`, { sectionIds }).then((r) => r.data);
export const mergeSections = (proposalId, sectionIds) =>
  axiosClient.post(`/proposals/${proposalId}/sections/merge`, { sectionIds }).then((r) => r.data);
export const importFlowResults = (id, json) =>
  axiosClient.post(`/proposals/${id}/import`, { json }).then((r) => r.data);
export const confirmHandoff = (id) =>
  axiosClient.post(`/proposals/${id}/handoff-confirmed`).then((r) => r.data);
/** Undoes confirmHandoff. Rejected with a 409 once results have been imported. */
export const reopenHandoff = (id) =>
  axiosClient.post(`/proposals/${id}/handoff-reopen`).then((r) => r.data);
export const submitForApproval = (id) => axiosClient.post(`/proposals/${id}/submit`).then((r) => r.data);
export const finalizeProposal = (id) => axiosClient.post(`/proposals/${id}/finalize`).then((r) => r.data);

// Plain URL strings — these are opened with window.open rather than fetched,
// so the export routes deliberately stay unauthenticated (see the server).
export const exportProposalUrl = (id) => `${axiosClient.defaults.baseURL}/proposals/${id}/export`;
export const exportProposalXlsxUrl = (id) =>
  `${axiosClient.defaults.baseURL}/proposals/${id}/export/xlsx`;

/** The PDF the user must drop into OneDrive — the converted one when the upload was .xlsx. */
export const rfpFileUrl = (proposal) =>
  `${axiosClient.defaults.baseURL.replace(/\/api\/?$/, '')}${proposal.handoffPdfPath || proposal.rfpFilePath}`;

/** onProgress reports 0-100 while the file uploads — worth showing on a 25MB RFP. */
export const uploadRfp = (formData, onProgress) =>
  axiosClient
    .post('/rfps', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) =>
        onProgress?.(e.total ? Math.round((e.loaded * 100) / e.total) : 0)
    })
    .then((r) => r.data);

export const getHandoffConfig = () => axiosClient.get('/config/handoff').then((r) => r.data);

/**
 * Returns { blob, warning }. A POST, so it can't go through window.open — the
 * caller builds an object URL and clicks a synthetic <a download>.
 */
export const convertXlsxToPdf = (formData) =>
  axiosClient
    .post('/convert/xlsx-to-pdf', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob'
    })
    .then((r) => ({ blob: r.data, warning: r.headers['x-conversion-warning'] || '' }));
