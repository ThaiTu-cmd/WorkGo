import { http } from '../client';
import { verificationApi } from '../verificationApi';

jest.mock('../client', () => ({ http: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));

test('a provider can list and withdraw their own pending verification', async () => {
  await verificationApi.getMy(0, 20);
  await verificationApi.remove('verification-1');
  expect(http.get).toHaveBeenCalledWith('/identity/provider-verifications/my?page=0&size=20');
  expect(http.delete).toHaveBeenCalledWith('/identity/provider-verifications/verification-1');
});
