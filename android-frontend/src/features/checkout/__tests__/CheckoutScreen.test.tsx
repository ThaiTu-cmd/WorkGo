import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { addressApi } from '@/api/addressApi';
import { availabilityApi } from '@/api/availabilityApi';
import { ApiError } from '@/api/errors';
import { orderApi } from '@/api/orderApi';
import { useServiceDetail } from '@/features/catalog/hooks';

import { CheckoutScreen } from '../CheckoutScreen';

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({ serviceId: 's1', packageId: 'pk1' }),
}));
jest.mock('@/auth/useRequireAuth', () => ({ useRequireAuth: () => true }));
jest.mock('@/features/catalog/hooks', () => ({ useServiceDetail: jest.fn() }));
jest.mock('@/api/orderApi', () => ({ orderApi: { createOrder: jest.fn(), getRewardQuote: jest.fn() } }));
jest.mock('@/api/availabilityApi', () => ({ availabilityApi: { getSlots: jest.fn() } }));
jest.mock('@/api/addressApi', () => ({ addressApi: { getMy: jest.fn() } }));

const detail = (executionType: 'DIGITAL' | 'ONSITE') => ({
  isPending: false,
  isError: false,
  data: {
    serviceId: 's1',
    title: 'Thiết kế logo',
    executionType,
    packages: [{ id: 'pk1', tier: 'BASIC', name: 'Cơ bản', description: '', price: 500000, deliveryDays: 3, durationMinute: null, revisionLimit: 2 }],
    addons: [{ id: 'a1', name: 'Giao gấp', description: '', price: 100000 }],
  },
});

function renderCheckout() {
  // gcTime Infinity: no garbage-collection timers left running after the test.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <CheckoutScreen />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (availabilityApi.getSlots as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (addressApi.getMy as jest.Mock).mockResolvedValue({ result: { data: [] } });
  (orderApi.getRewardQuote as jest.Mock).mockResolvedValue({ result: { reference: 'quote-1', expiresAt: '2099-01-01T00:00:00Z', points: 10, remainingPairCap: 100, remainingProviderCap: 100, modelVersion: 'v1' } });
});

test('shows the estimate for package + selected add-on', async () => {
  (useServiceDetail as jest.Mock).mockReturnValue(detail('DIGITAL'));
  await renderCheckout();
  expect(screen.getByTestId('checkout-total')).toHaveTextContent('500.000 ₫');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Giao gấp' }));
  expect(screen.getByTestId('checkout-total')).toHaveTextContent('600.000 ₫');
});

test('DIGITAL checkout creates a wallet order and opens its payment screen', async () => {
  (useServiceDetail as jest.Mock).mockReturnValue(detail('DIGITAL'));
  (orderApi.createOrder as jest.Mock).mockResolvedValue({ result: { orderId: 'o9' } });
  await renderCheckout();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Đặt dịch vụ' }));
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/payment/[orderId]', params: { orderId: 'o9' } })
  );
  expect(orderApi.createOrder).toHaveBeenCalledWith({ serviceId: 's1', packageId: 'pk1', addonIds: [], paymentMethod: 'WALLET', rewardQuoteRef: 'quote-1' }, expect.any(String));
  expect(screen.queryByRole('radio', { name: 'Tiền mặt tại chỗ' })).toBeNull();
});

test('ONSITE cash checkout opens the order without wallet payment', async () => {
  (useServiceDetail as jest.Mock).mockReturnValue(detail('ONSITE'));
  (availabilityApi.getSlots as jest.Mock).mockResolvedValue({ result: { data: [{ bookingSlotId: 'sl1', startedAt: '2099-11-12T10:00:00Z', endAt: '2099-11-12T11:00:00Z', status: 'AVAILABLE' }] } });
  (addressApi.getMy as jest.Mock).mockResolvedValue({ result: { data: [{ addressId: 'ad1', label: 'Nhà', line1: '12 Lê Lợi' }] } });
  (orderApi.createOrder as jest.Mock).mockResolvedValue({ result: { orderId: 'o9', paymentMethod: 'CASH' } });
  await renderCheckout();
  await fireEvent.press(await screen.findByRole('radio', { name: /2099/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Nhà' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Tiền mặt tại chỗ' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Đặt dịch vụ' }));
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/orders/[id]', params: { id: 'o9', role: 'CLIENT' } })
  );
  expect(orderApi.createOrder).toHaveBeenCalledWith(expect.objectContaining({ paymentMethod: 'CASH', bookingSlotId: 'sl1' }), expect.any(String));
});

test('ONSITE without slots shows the reason and never calls createOrder', async () => {
  (useServiceDetail as jest.Mock).mockReturnValue(detail('ONSITE'));
  await renderCheckout();
  expect(await screen.findByText('Dịch vụ chưa có lịch trống. Vui lòng quay lại sau.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).toBeDisabled();
  expect(orderApi.createOrder).not.toHaveBeenCalled();
  expect(availabilityApi.getSlots).toHaveBeenCalledWith('s1', { size: 100 });
});

test('server error is shown and the user stays on checkout', async () => {
  (useServiceDetail as jest.Mock).mockReturnValue(detail('DIGITAL'));
  (orderApi.createOrder as jest.Mock).mockRejectedValue(new ApiError(400, { code: 2001, message: 'Gói không còn hoạt động' }));
  await renderCheckout();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Đặt dịch vụ' }));
  expect(await screen.findByText('Gói không còn hoạt động')).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('retry after lost acknowledgement reuses the same key; changing the order creates a new key', async () => {
  (useServiceDetail as jest.Mock).mockReturnValue(detail('DIGITAL'));
  (orderApi.createOrder as jest.Mock).mockRejectedValue(new Error('Network request failed'));
  await renderCheckout();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Đặt dịch vụ' }));
  await waitFor(() => expect(orderApi.createOrder).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Đặt dịch vụ' }));
  await waitFor(() => expect(orderApi.createOrder).toHaveBeenCalledTimes(2));
  expect((orderApi.createOrder as jest.Mock).mock.calls[1][1]).toBe((orderApi.createOrder as jest.Mock).mock.calls[0][1]);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Giao gấp' }));
  await waitFor(() => expect(orderApi.getRewardQuote).toHaveBeenCalledWith({ serviceId: 's1', packageId: 'pk1', addonIds: ['a1'] }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Đặt dịch vụ' }));
  await waitFor(() => expect(orderApi.createOrder).toHaveBeenCalledTimes(3));
  expect((orderApi.createOrder as jest.Mock).mock.calls[2][1]).not.toBe((orderApi.createOrder as jest.Mock).mock.calls[0][1]);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Đặt dịch vụ' })).not.toBeDisabled());
});
