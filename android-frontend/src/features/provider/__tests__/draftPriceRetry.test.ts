import { catalogApi } from '@/api/catalogApi';
import { newSaveProgress, saveService } from '../hooks';

jest.mock('@/api/catalogApi', () => ({
  catalogApi: {
    createService: jest.fn(async () => ({ result: { serviceId: 'draft' } })),
    updateService: jest.fn(async () => ({})),
    createPackage: jest.fn(async () => ({ result: { packageId: 'package' } })),
  },
}));

test('retry updates the draft price before creating the missing package', async () => {
  const api = jest.mocked(catalogApi);
  const progress = newSaveProgress();
  const input = {
    serviceId: null,
    info: { title: 'Appliance repair', categoryId: 'category', executionType: 'ONSITE' as const, description: 'Repair for household appliances' },
    packages: [{ name: 'Repair', price: 200000 }],
    images: [],
    hasCover: false,
    publish: false,
  };
  api.createPackage.mockRejectedValueOnce(new Error('catalog unavailable'));
  await expect(saveService(input, progress)).rejects.toThrow('catalog unavailable');

  await saveService({ ...input, packages: [{ name: 'Repair', price: 300000 }] }, progress);
  expect(api.createService).toHaveBeenCalledTimes(1);
  expect(api.updateService).toHaveBeenCalledWith('draft', expect.objectContaining({ basePrice: 300000 }));
  expect(api.createPackage).toHaveBeenLastCalledWith('draft', expect.objectContaining({ price: 300000 }));
  expect(api.updateService.mock.invocationCallOrder[0]).toBeLessThan(api.createPackage.mock.invocationCallOrder[1]);
});
