import axiosClient from './axiosClient';

export const getProposals = (q) => axiosClient.get('/proposals', { params: { q } }).then((r) => r.data);
export const getProposal = (id) => axiosClient.get(`/proposals/${id}`).then((r) => r.data);
export const getFlags = () => axiosClient.get('/proposals/flags').then((r) => r.data);
export const updateSection = (proposalId, sectionId, payload) =>
  axiosClient.patch(`/proposals/${proposalId}/sections/${sectionId}`, payload).then((r) => r.data);
export const submitForApproval = (id) => axiosClient.post(`/proposals/${id}/submit`).then((r) => r.data);
export const finalizeProposal = (id) => axiosClient.post(`/proposals/${id}/finalize`).then((r) => r.data);
export const exportProposalUrl = (id) =>
  `${axiosClient.defaults.baseURL}/proposals/${id}/export`;

export const uploadRfp = (formData) =>
  axiosClient
    .post('/rfps', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data);
