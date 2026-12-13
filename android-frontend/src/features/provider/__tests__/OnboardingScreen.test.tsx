import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { verificationApi } from '@/api/verificationApi';
import { providerApi } from '@/api/providerApi';
import { OnboardingScreen } from '../OnboardingScreen';
import { useMyProviderProfile } from '../hooks';

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('@/auth/useRequireAuth', () => ({ useRequireAuth: () => true }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ claims: { scope: 'ROLE_CLIENT' }, refresh: jest.fn() }) }));
jest.mock('../hooks', () => ({ useMyProviderProfile: jest.fn(), useCreateProviderProfile: () => ({ mutateAsync: jest.fn(), isPending: false }) }));
jest.mock('@/api/verificationApi', () => ({ verificationApi: { getMy: jest.fn(), submit: jest.fn(), remove: jest.fn() } }));
jest.mock('@/api/providerApi', () => ({ providerApi: { updateMyProfile: jest.fn() } }));

test('shows a pending verification with its supported withdraw action', async () => {
  (useMyProviderProfile as jest.Mock).mockReturnValue({ isPending: false, isError: false, data: { businessName: 'Studio', verificationStatus: 'PENDING' } });
  (verificationApi.getMy as jest.Mock).mockResolvedValue({ result: { data: [{ providerVerificationId: 'v1', verificationStatus: 'PENDING', verificationType: 'IDENTITY_CARD', documentType: 'CCCD', submittedAt: '2026-11-27T00:00:00Z' }] } });
  (verificationApi.remove as jest.Mock).mockResolvedValue({ code: 1000, result: null });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><OnboardingScreen /></QueryClientProvider>);
  expect(await screen.findByText(/CCCD · Đang chờ duyệt/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Rút hồ sơ để nộp lại' }));
  expect(verificationApi.remove).toHaveBeenCalledWith('v1');
});

test('an existing unverified provider can submit verification after a previous attempt failed', async () => {
  (useMyProviderProfile as jest.Mock).mockReturnValue({ isPending: false, isError: false, data: { businessName: 'Studio', verificationStatus: 'PENDING' } });
  (verificationApi.getMy as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (verificationApi.submit as jest.Mock).mockResolvedValue({ result: { providerVerificationId: 'v2', verificationStatus: 'PENDING' } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><OnboardingScreen /></QueryClientProvider>);
  await fireEvent.changeText(await screen.findByLabelText('Số CCCD (9–12 chữ số)'), '123456789');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi hồ sơ xác minh' }));
  await waitFor(() => expect(verificationApi.submit).toHaveBeenCalledWith({ verificationType: 'IDENTITY_CARD', documentType: 'CCCD: 123456789' }));
});

test('provider can save own name, bio and accepting-orders status', async () => {
  (useMyProviderProfile as jest.Mock).mockReturnValue({ isPending: false, isError: false, data: { providerProfileId: 'p1', businessName: 'Studio', bio: 'Original bio', isAcceptingOrders: true, verificationStatus: 'VERIFIED' } });
  (verificationApi.getMy as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (providerApi.updateMyProfile as jest.Mock).mockResolvedValue({ result: { providerProfileId: 'p1', businessName: 'New Studio', bio: 'New detailed profile bio', isAcceptingOrders: false } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><OnboardingScreen /></QueryClientProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Sửa hồ sơ Provider' }));
  await fireEvent.changeText(screen.getByLabelText('Tên thương hiệu'), 'New Studio');
  await fireEvent.changeText(screen.getByLabelText('Giới thiệu Provider'), 'New detailed profile bio');
  await fireEvent.press(screen.getByRole('button', { name: 'Tạm ngừng nhận đơn' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu hồ sơ Provider' }));
  await waitFor(() => expect(providerApi.updateMyProfile).toHaveBeenCalledWith({ businessName: 'New Studio', bio: 'New detailed profile bio', isAcceptingOrders: false }));
});
