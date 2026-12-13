import { verificationApi } from '../verificationApi';
import { http } from '../client';

jest.mock('../client', () => ({
  http: { get: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));

test('KYC pagination accepts both caller forms and targets signed document URL', async () => {
  await verificationApi.getMy(2, 5);
  await verificationApi.getMy({ page: 3, size: 7 });
  await verificationApi.getDownloadUrl('verification-id', 'document-id');
  expect(http.get).toHaveBeenNthCalledWith(1, '/identity/provider-verifications/my?page=2&size=5');
  expect(http.get).toHaveBeenNthCalledWith(2, '/identity/provider-verifications/my?page=3&size=7');
  expect(http.get).toHaveBeenNthCalledWith(3,
    '/identity/provider-verifications/verification-id/documents/document-id/download-url');
});
