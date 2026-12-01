import { http } from './client';
import type { ApiResponse, PageResponse } from './types';

export type VerificationSubmitBody = {
  verificationType: 'IDENTITY' | 'IDENTITY_CARD' | 'BUSINESS';
  documentType: string;
};

export type VerificationDto = {
  providerVerificationId: string;
  verificationType: VerificationSubmitBody['verificationType'];
  documentType: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  submittedAt?: string | null;
};

export const verificationApi = {
  submit: (body: VerificationSubmitBody) =>
    http.post<ApiResponse<VerificationDto>>('/identity/provider-verifications', body),

  getMy: (page = 0, size = 10) =>
    http.get<ApiResponse<PageResponse<VerificationDto>>>(`/identity/provider-verifications/my?page=${page}&size=${size}`),

  remove: (verificationId: string) =>
    http.delete<ApiResponse<void>>(`/identity/provider-verifications/${encodeURIComponent(verificationId)}`),
};
