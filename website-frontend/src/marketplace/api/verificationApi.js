import axiosClient from './axiosClient.js';

// identity-service provider verifications via gateway (/api/v1/identity/provider-verifications/**).
export const verificationApi = {
  submit: (body) => axiosClient.post('/identity/provider-verifications', body),

  getMy: (pageOrOpts = 0, size = 10) => {
    const params =
      pageOrOpts && typeof pageOrOpts === 'object'
        ? { page: pageOrOpts.page ?? 0, size: pageOrOpts.size ?? 10 }
        : { page: pageOrOpts, size };
    return axiosClient.get('/identity/provider-verifications/my', { params });
  },

  getById: (verificationId) =>
    axiosClient.get(`/identity/provider-verifications/${verificationId}`),

  listDocuments: (verificationId) =>
    axiosClient.get(`/identity/provider-verifications/${verificationId}/documents`),

  uploadDocument: (verificationId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return axiosClient.post(`/identity/provider-verifications/${verificationId}/documents`, formData);
  },

  downloadDocument: async (verificationId, documentId) => {
    const response = await axiosClient.get(`/identity/provider-verifications/${verificationId}/documents/${documentId}/download-url`);
    const signedPath = response?.result?.url;
    if (!signedPath?.startsWith(`/provider-verifications/documents/${documentId}/content?`)) {
      throw new Error('Invalid document download URL');
    }
    return axiosClient.get(`/identity${signedPath}`, { responseType: 'blob' });
  },

  listByStatus: ({ status = 'PENDING', page = 0, size = 10 } = {}) =>
    axiosClient.get('/identity/provider-verifications', { params: { status, page, size } }),

  review: (verificationId, verificationStatus) =>
    axiosClient.put(`/identity/provider-verifications/${verificationId}/review`, { verificationStatus }),

  remove: (verificationId) =>
    axiosClient.delete(`/identity/provider-verifications/${verificationId}`),
};

export default verificationApi;
