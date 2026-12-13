import { catalogApi } from '../catalogApi';
import { http } from '../client';

jest.mock('../client', () => ({ http: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() } }));
jest.mock('@/lib/image', () => ({ imageFormData: jest.fn(async () => new FormData()) }));

beforeEach(() => jest.clearAllMocks());

test('setServiceStatus is a single PATCH /status with only the status', async () => {
  await catalogApi.setServiceStatus('s1', 'PAUSED');
  expect(http.patch).toHaveBeenCalledWith('/catalog/services/s1/status', { status: 'PAUSED' });
  expect(http.get).not.toHaveBeenCalled();
  expect(http.put).not.toHaveBeenCalled();
});

test('provider add-ons use catalog owner endpoints', async () => {
  const body = { name: 'Giao gấp', description: '', price: 100000, currency: 'VND' };
  await catalogApi.createAddon('s1', body);
  await catalogApi.updateAddon('a1', body);
  await catalogApi.deleteAddon('a1');
  expect(http.post).toHaveBeenCalledWith('/catalog/addons/service/s1', body);
  expect(http.put).toHaveBeenCalledWith('/catalog/addons/a1', body);
  expect(http.delete).toHaveBeenCalledWith('/catalog/addons/a1');
});

test('media cover is sent as a query parameter and existing media can be removed', async () => {
  await catalogApi.uploadImage('s1', 'file:///cover.jpg', true);
  await catalogApi.deleteMedia('m1');
  expect(http.post).toHaveBeenCalledWith('/catalog/medias/services/s1/upload', expect.any(FormData), { params: { cover: true } });
  expect(http.delete).toHaveBeenCalledWith('/catalog/medias/m1');
});

test('an existing package can be removed', async () => {
  await catalogApi.deletePackage('p1');
  expect(http.delete).toHaveBeenCalledWith('/catalog/packages/p1');
});

test('listServices forwards keyword, sort and page to Catalog', async () => {
  await catalogApi.listServices({ keyword: 'logo', sort: 'PRICE_ASC', page: 2, size: 12 });
  expect(http.get).toHaveBeenCalledWith('/catalog/services', { params: {
    page: 2, size: 12, categoryId: undefined, providerId: undefined, keyword: 'logo', sort: 'PRICE_ASC',
    executionType: undefined, minPrice: undefined, maxPrice: undefined,
  } });
});
