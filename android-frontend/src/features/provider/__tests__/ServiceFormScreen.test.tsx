import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ApiError } from '@/api/errors';
import { catalogApi } from '@/api/catalogApi';
import { useServiceDetail } from '@/features/catalog/hooks';

import { useSaveService } from '../hooks';
import { ServiceFormScreen } from '../ServiceFormScreen';
jest.mock('@/auth/AuthProvider',()=>({useAuth:()=>({status:'signedIn',claims:{userId:'provider'}})}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 's1' }),
}));
jest.mock('@/auth/useRequireAuth', () => ({ useRequireAuth: () => true }));
jest.mock('@/lib/image', () => ({ pickImage: jest.fn() }));
jest.mock('@/api/catalogApi', () => ({ catalogApi: { getFaqs:jest.fn().mockResolvedValue({result:[]}), getAddons: jest.fn(), createAddon: jest.fn(), updateAddon: jest.fn(), deleteAddon: jest.fn(), deletePackage: jest.fn(), deleteMedia: jest.fn() } }));
jest.mock('@/features/catalog/hooks', () => ({
  useServiceDetail: jest.fn(),
  useCategories: () => ({ data: { roots: [{ categoryId: 'c1', name: 'Sửa chữa' }], all: [{ categoryId: 'c1', name: 'Sửa chữa' }] } }),
}));
jest.mock('../hooks', () => ({
  ...jest.requireActual('../hooks'),
  useSaveService: jest.fn(),
  useMyProviderProfile: () => ({ data: { verificationStatus: 'VERIFIED' }, isPending: false }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  (catalogApi.getAddons as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (useServiceDetail as jest.Mock).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      slug: 'sua-may-lanh',
      title: 'Sửa máy lạnh tận nơi',
      categoryId: 'c1',
      executionType: 'ONSITE',
      description: 'Vệ sinh và sửa máy lạnh tại nhà, có bảo hành.',
      packages: [{ id: 'pk1', name: 'Cơ bản', price: 250000, durationMinute: 60 }],
      mediaList: [],
    },
  });
});

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(<QueryClientProvider client={client}><ServiceFormScreen /></QueryClientProvider>);
}

test('a save rejected with 1025 shows the owner message', async () => {
  const mutateAsync = jest.fn().mockRejectedValue(new ApiError(403, { code: 1025, message: 'You are not the owner of this service' }));
  (useSaveService as jest.Mock).mockReturnValue({ mutateAsync, isPending: false });
  await renderForm();
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  expect(await screen.findByText('Bạn không phải chủ dịch vụ này.')).toBeTruthy();
  expect(mutateAsync).toHaveBeenCalledTimes(1);
});

test('an existing service can add a priced option through catalog', async () => {
  (useSaveService as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
  (catalogApi.createAddon as jest.Mock).mockResolvedValue({ result: { addOnId: 'a1', name: 'Giao gấp', price: 100000 } });
  await renderForm();
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp' }));
  await fireEvent.changeText(await screen.findByLabelText('Tên tuỳ chọn'), 'Giao gấp');
  await fireEvent.changeText(screen.getByLabelText('Giá tuỳ chọn (VND)'), '100000');
  await fireEvent.press(screen.getByRole('button', { name: 'Thêm tuỳ chọn' }));
  await waitFor(() => expect(catalogApi.createAddon).toHaveBeenCalledWith('s1', { name: 'Giao gấp', description: '', price: 100000, currency: 'VND' }));
});

test('an existing option can be updated and removed', async () => {
  (useSaveService as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
  (catalogApi.getAddons as jest.Mock).mockResolvedValue({ result: { data: [{ addOnId: 'a1', name: 'Giao gấp', description: '', price: 100000 }] } });
  (catalogApi.updateAddon as jest.Mock).mockResolvedValue({ result: { addOnId: 'a1', name: 'Giao sớm', price: 120000 } });
  (catalogApi.deleteAddon as jest.Mock).mockResolvedValue({ code: 1000 });
  await renderForm();
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Sửa Giao gấp' }));
  await fireEvent.changeText(screen.getByLabelText('Tên tuỳ chọn'), 'Giao sớm');
  await fireEvent.changeText(screen.getByLabelText('Giá tuỳ chọn (VND)'), '120000');
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu tuỳ chọn' }));
  await waitFor(() => expect(catalogApi.updateAddon).toHaveBeenCalledWith('a1', { name: 'Giao sớm', description: '', price: 120000, currency: 'VND' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa Giao gấp' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận xóa Giao gấp' }));
  await waitFor(() => expect(catalogApi.deleteAddon).toHaveBeenCalledWith('a1'));
});

test('loads a later add-on page so its options can be managed', async () => {
  (useSaveService as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
  (catalogApi.getAddons as jest.Mock).mockImplementation((_id: string, page = 0) => Promise.resolve({ result: {
    currentPage: page, totalPages: 2,
    data: [{ addOnId: `a${page}`, name: `Option ${page}`, description: '', price: 10000 }],
  } }));
  await renderForm();
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp' }));
  expect(await screen.findByRole('button', { name: 'Sửa Option 0' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Tải thêm tuỳ chọn' }));
  expect(await screen.findByRole('button', { name: 'Sửa Option 1' })).toBeTruthy();
  expect(catalogApi.getAddons).toHaveBeenCalledWith('s1', 1, 20);
});

test('an owner can remove an extra package and an existing image after confirmation', async () => {
  (useSaveService as jest.Mock).mockReturnValue({ mutateAsync: jest.fn(), isPending: false });
  (useServiceDetail as jest.Mock).mockReturnValue({ isPending: false, isError: false, data: {
    slug: 'sua-may-lanh', title: 'Sửa máy lạnh tận nơi', categoryId: 'c1', executionType: 'ONSITE',
    description: 'Vệ sinh và sửa máy lạnh tại nhà, có bảo hành.',
    packages: [{ id: 'pk1', name: 'Cơ bản', price: 250000, durationMinute: 60 }, { id: 'pk2', name: 'Nâng cao', price: 400000, durationMinute: 90 }],
    mediaList: [{ id: 'm1', url: 'https://example.com/cover.jpg', isCover: true }],
  } });
  (catalogApi.deletePackage as jest.Mock).mockResolvedValue({ code: 1000 });
  (catalogApi.deleteMedia as jest.Mock).mockResolvedValue({ code: 1000 });
  await renderForm();
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa gói Nâng cao' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận xóa gói Nâng cao' }));
  await waitFor(() => expect(catalogApi.deletePackage).toHaveBeenCalledWith('pk2'));
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa ảnh' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận xóa ảnh' }));
  await waitFor(() => expect(catalogApi.deleteMedia).toHaveBeenCalledWith('m1'));
});
