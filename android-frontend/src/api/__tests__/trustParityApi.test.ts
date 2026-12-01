import { http } from '../client';
import { trustApi } from '../trustApi';

jest.mock('../client', () => ({ http: { get: jest.fn(), post: jest.fn() } }));

test('loads the authenticated user reports and sanction appeals', async () => {
  await trustApi.getMyReports();
  await trustApi.getMyAppeals();
  expect(http.get).toHaveBeenCalledWith('/trust/reports/my-reports', { params: { page: 0, size: 20 } });
  expect(http.get).toHaveBeenCalledWith('/identity/sanction-appeals/me');
});
