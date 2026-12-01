import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { providerApi } from '@/api/providerApi';
import { reviewApi } from '@/api/reviewApi';
import { useServices } from '@/features/catalog/hooks';
import { ProviderProfileScreen } from '../ProviderProfileScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/api/providerApi', () => ({ providerApi: { getProvider: jest.fn() } }));
jest.mock('@/api/reviewApi', () => ({ reviewApi: { getProviderReviews: jest.fn() } }));
jest.mock('@/features/catalog/hooks', () => ({ useServices: jest.fn() }));

test('shows provider services/reviews and chats using the user id', async () => {
  (providerApi.getProvider as jest.Mock).mockResolvedValue({ result: { providerProfileId: 'profile-1', userId: 'user-1', businessName: 'Studio', bio: 'Design', verificationStatus: 'VERIFIED' } });
  (reviewApi.getProviderReviews as jest.Mock).mockResolvedValue({ result: { ratingAvg: 5, ratingCount: 1, reviews: { data: [{ reviewId: 'r1', orderId: 'o1', reviewerId: 'u2', revieweeId: 'user-1', rating: 5, comment: 'Great work' }] } } });
  (useServices as jest.Mock).mockReturnValue({ data: [{ serviceId: 's1', providerId: 'profile-1', title: 'Logo', categoryName: 'Design', executionType: 'DIGITAL', provider: { name: 'Studio' }, basePrice: 100000 }], isPending: false });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ProviderProfileScreen providerId="profile-1" /></QueryClientProvider>);
  expect((await screen.findAllByText('Studio')).length).toBeGreaterThan(0);
  expect(await screen.findByText('Great work')).toBeTruthy();
  expect(screen.getByText('Logo')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Nhắn tin' }));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/chat/[id]', params: expect.objectContaining({ participantId: 'user-1' }) }));
});
