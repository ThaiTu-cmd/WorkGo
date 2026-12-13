import { http } from './client';
import type { ApiResponse, PageResponse } from './types';

export type VerificationSubmitBody = {
  verificationType: 'IDENTITY_CARD' | 'BUSINESS_LICENSE' | 'TAX_CODE' | 'PROFESSIONAL_CERT';
  documentType: string;
};

export type VerificationDto = {
  providerVerificationId: string;
  verificationType: VerificationSubmitBody['verificationType'];
  documentType: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  submittedAt?: string | null;
};

export type VerificationDocumentDto = {
  verificationDocumentId: string;
  id?: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
};

export const verificationApi = {
  submit: (body: VerificationSubmitBody) =>
    http.post<ApiResponse<VerificationDto>>('/identity/provider-verifications', body),

  listDocuments: (verificationId: string) =>
    http.get<ApiResponse<VerificationDocumentDto[]>>(`/identity/provider-verifications/${encodeURIComponent(verificationId)}/documents`),

  uploadDocument: (verificationId: string, file: { uri: string; name: string; type: string }) => {
    const body = new FormData();
    body.append('file', file as unknown as Blob);
    return http.post<ApiResponse<VerificationDocumentDto>>(
      `/identity/provider-verifications/${encodeURIComponent(verificationId)}/documents`,
      body
    );
  },

  getDownloadUrl: (verificationId: string, documentId: string) =>
    http.get<ApiResponse<{ url: string; expiresAt: string }>>(
      `/identity/provider-verifications/${encodeURIComponent(verificationId)}/documents/${encodeURIComponent(documentId)}/download-url`
    ),

  getMy: (pageOrOptions: number | { page?: number; size?: number } = 0, size = 10) => {
    const page = typeof pageOrOptions === 'number' ? pageOrOptions : (pageOrOptions.page ?? 0);
    const pageSize = typeof pageOrOptions === 'number' ? size : (pageOrOptions.size ?? 10);
    return http.get<ApiResponse<PageResponse<VerificationDto>>>(
      `/identity/provider-verifications/my?page=${page}&size=${pageSize}`
    );
  },

  remove: (verificationId: string) =>
    http.delete<ApiResponse<void>>(`/identity/provider-verifications/${encodeURIComponent(verificationId)}`),
};
