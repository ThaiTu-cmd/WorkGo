import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InboxScreen } from '../InboxScreen';
import { communicationApi } from '@/api/communicationApi';
import { authApi } from '@/api/authApi';
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ claims: { userId: 'u1' } }) }));
jest.mock('@/api/communicationApi', () => ({ communicationApi: { getConversations: jest.fn() } }));
jest.mock('@/api/authApi', () => ({ authApi: { getPublicUserProfile: jest.fn() } }));
test('conversation list opens the server conversation ID', async () => {
  (communicationApi.getConversations as jest.Mock).mockResolvedValue({ result: { data: [{ id: 'c99', contextType: 'ORDER', contextId: 'o1', unreadCount: 2, participants: [{ userId: 'u1' }, { userId: 'u2' }], lastMessagePreview: 'Hello' }] } });
  (authApi.getPublicUserProfile as jest.Mock).mockResolvedValue({ result: { userId: 'u2', firstName: 'Lan', lastName: 'Nguyen' } });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><InboxScreen /></QueryClientProvider>);
  await fireEvent.press(await screen.findByText('Lan Nguyen'));
  expect(screen.getByText('Hello')).toBeTruthy();
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith({ pathname: '/chat/[id]', params: { id: 'c99' } }));
});
