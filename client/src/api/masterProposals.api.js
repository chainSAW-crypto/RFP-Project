import axiosClient from './axiosClient';

export const getMasterProposals = (q) =>
  axiosClient.get('/master-proposals', { params: { q } }).then((r) => r.data);
export const createMasterProposal = (payload) =>
  axiosClient.post('/master-proposals', payload).then((r) => r.data);
export const updateMasterProposal = (id, payload) =>
  axiosClient.patch(`/master-proposals/${id}`, payload).then((r) => r.data);
export const setDefaultMasterProposal = (id) =>
  axiosClient.post(`/master-proposals/${id}/default`).then((r) => r.data);
export const archiveMasterProposal = (id) =>
  axiosClient.post(`/master-proposals/${id}/archive`).then((r) => r.data);
export const restoreMasterProposal = (id) =>
  axiosClient.post(`/master-proposals/${id}/restore`).then((r) => r.data);
