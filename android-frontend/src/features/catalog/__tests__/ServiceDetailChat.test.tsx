import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ServiceDetailScreen } from '../ServiceDetailScreen';
import { useServiceDetail } from '../hooks';
jest.mock('@/api/catalogApi',()=>({catalogApi:{isSaved:jest.fn().mockResolvedValue({result:false})}}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({ id: 'service-1' }) }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ status: 'signedIn' }) }));
jest.mock('../hooks', () => ({ useServiceDetail: jest.fn() }));
jest.mock('@/features/reviews/ServiceReviewsSection', () => ({ ServiceReviewsSection: () => null }));

test('service chat sends provider user id and service context', async () => {
  (useServiceDetail as jest.Mock).mockReturnValue({
    isPending: false, isError: false,
    data: {
      serviceId: 'service-1', providerId: 'provider-profile', title: 'Service',
      provider: { providerId: 'provider-profile', userId: 'provider-user', name: 'Expert', isVerified: true },
      mediaList: [], packages: [], addons: [], categoryName: 'Design', executionType: 'DIGITAL',
      basePrice: 100000, avgRating: null, reviewCount: 0, orderCount: 0,
    },
  });
  const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
  await render(<QueryClientProvider client={client}><ServiceDetailScreen /></QueryClientProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Nhắn tin' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/chat/[id]', params: expect.objectContaining({ participantId: 'provider-user', contextType: 'SERVICE', contextId: 'service-1' }) });
});
