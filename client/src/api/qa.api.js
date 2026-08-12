import axiosClient from './axiosClient';

export const getQaEntries = (params) => axiosClient.get('/qa', { params }).then((r) => r.data);
export const getPendingQaEntries = () => axiosClient.get('/qa/pending').then((r) => r.data);
export const createQaEntry = (payload) => axiosClient.post('/qa', payload).then((r) => r.data);
export const updateQaEntry = (id, payload) => axiosClient.patch(`/qa/${id}`, payload).then((r) => r.data);
export const deleteQaEntry = (id) => axiosClient.delete(`/qa/${id}`).then((r) => r.data);
export const approveQaEntry = (id) => axiosClient.post(`/qa/${id}/approve`).then((r) => r.data);
export const rejectQaEntry = (id) => axiosClient.post(`/qa/${id}/reject`).then((r) => r.data);
