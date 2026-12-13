import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { providerApi } from '@/api/providerApi';
import { reviewApi } from '@/api/reviewApi';
import { catalogApi } from '@/api/catalogApi';
import { trustApi } from '@/api/trustApi';
import { authApi } from '@/api/authApi';
import { ProviderProfileScreen } from '../ProviderProfileScreen';

const mockPush = jest.fn();
let mockStatus = 'signedIn';
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock('@/features/trust/ReportTargetCard', () => ({ ReportTargetCard: () => null }));
jest.mock('@/api/providerApi', () => ({ providerApi: { getProvider: jest.fn(), getProviderSkills: jest.fn(), getPortfolio: jest.fn() } }));
jest.mock('@/api/reviewApi', () => ({ reviewApi: { getProviderReviews: jest.fn() } }));
jest.mock('@/api/catalogApi', () => ({ catalogApi: { listServices: jest.fn() } }));
jest.mock('@/api/trustApi', () => ({ trustApi: { getProviderReputation: jest.fn() } }));
jest.mock('@/api/authApi', () => ({ authApi: { getPublicUserProfile: jest.fn() } }));

test('shows provider services/reviews and chats using the user id', async () => {
  mockStatus = 'signedIn';
  (providerApi.getProvider as jest.Mock).mockResolvedValue({ result: { providerProfileId: 'profile-1', userId: 'user-1', businessName: 'Studio', bio: 'Design', verificationStatus: 'VERIFIED', acceptingOrders: true } });
  (reviewApi.getProviderReviews as jest.Mock).mockResolvedValue({ result: { ratingAvg: 5, ratingCount: 1, reviews: { data: [{ reviewId: 'r1', orderId: 'o1', reviewerId: 'u2', revieweeId: 'user-1', rating: 5, comment: 'Great work' }] } } });
  (catalogApi.listServices as jest.Mock).mockResolvedValue({ result: { data: [{ serviceId: 's1', providerId: 'profile-1', title: 'Logo', categoryId: 'c1', executionType: 'DIGITAL', basePrice: 100000 }] } });
  (providerApi.getProviderSkills as jest.Mock).mockResolvedValue({ result: [] });
  (providerApi.getPortfolio as jest.Mock).mockResolvedValue({ result: [] });
  (trustApi.getProviderReputation as jest.Mock).mockResolvedValue({ result: { score: 80 } });
  (authApi.getPublicUserProfile as jest.Mock).mockResolvedValue({ result: { userId: 'u2', userName: 'reviewer' } });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ProviderProfileScreen providerId="profile-1" /></QueryClientProvider>);
  expect((await screen.findAllByText('Studio')).length).toBeGreaterThan(0);
  expect(await screen.findByText('Great work')).toBeTruthy();
  expect(screen.getByText('Logo')).toBeTruthy();
  expect(screen.getByText('Đang nhận việc')).toBeTruthy();
  expect(screen.getByText('Uy tín: 80/100 · Giới hạn theo dải điểm: 1 đơn đồng thời')).toBeTruthy();
  expect(catalogApi.listServices).toHaveBeenCalledWith({ providerId: 'profile-1', size: 50 });
  expect(await screen.findByText('reviewer')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Nhắn tin' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/chat/[id]', params: expect.objectContaining({ participantId: 'user-1' }) }));
});

test('guest can view a provider but must sign in to start chat', async () => {
  mockStatus = 'guest';
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ProviderProfileScreen providerId="profile-1" /></QueryClientProvider>);
  expect(await screen.findByText('Logo')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Nhắn tin' }));
  expect(mockPush).toHaveBeenCalledWith('/auth/login');
});
