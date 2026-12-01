import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { paymentApi } from '@/api/paymentApi';
import { qk } from '@/api/queryKeys';
import { PayoutSettingsScreen } from '../PayoutSettingsScreen';

jest.mock('@/auth/useRequireAuth', () => ({ useRequireAuth: () => true }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ status: 'signedIn', claims: { userId: 'u1' } }) }));
jest.mock('@/api/paymentApi', () => ({ paymentApi: { getWallet: jest.fn(), getBeneficiaries: jest.fn(), getPayoutReceipt: jest.fn(), requestPayout: jest.fn() } }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (paymentApi.getWallet as jest.Mock).mockResolvedValue({ result: { balance: 1000000, outstandingFee: 0 } });
  (paymentApi.getBeneficiaries as jest.Mock).mockResolvedValue({ result: [{ id: 'b1', bankCode: 'VCB', accountName: 'NGUYEN VAN A', accountNumber: '0071001234567' }] });
  (paymentApi.getPayoutReceipt as jest.Mock).mockRejectedValue({ status: 404 });
});

test('withdraws without a nonexistent saved settings API and reuses the key after a lost response', async () => {
  (paymentApi.requestPayout as jest.Mock).mockRejectedValue(new Error('Network request failed'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><PayoutSettingsScreen /></QueryClientProvider>);
  await fireEvent.press(await screen.findByText('VCB ? ****4567'));
  await fireEvent.changeText(screen.getByPlaceholderText('500000'), '100000');
  const button = () => screen.getByRole('button', { name: 'Tạo lệnh rút tiền' });
  await waitFor(() => expect(button()).not.toBeDisabled());
  await fireEvent.press(button());
  await waitFor(() => expect(paymentApi.requestPayout).toHaveBeenCalledTimes(1));
  expect(paymentApi.requestPayout).toHaveBeenCalledWith({ verifiedBeneficiaryId: 'b1', amount: 100000, bankCode: 'VCB', accountName: 'NGUYEN VAN A', accountNumber: '0071001234567' }, expect.any(String));
  await waitFor(() => expect(button()).not.toBeDisabled());
  await fireEvent.press(button());
  await waitFor(() => expect(paymentApi.requestPayout).toHaveBeenCalledTimes(2));
  expect((paymentApi.requestPayout as jest.Mock).mock.calls[1][1]).toBe((paymentApi.requestPayout as jest.Mock).mock.calls[0][1]);
  await waitFor(() => expect(button()).not.toBeDisabled());
});

test('accepts the backend minimum of 50000 VND', async () => {
  (paymentApi.getWallet as jest.Mock).mockResolvedValue({ result: { balance: 50000, outstandingFee: 0 } });
  (paymentApi.requestPayout as jest.Mock).mockResolvedValue({ result: { payoutId: 'p1', status: 'REQUESTED' } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><PayoutSettingsScreen /></QueryClientProvider>);
  await fireEvent.press(await screen.findByText('VCB ? ****4567'));
  await fireEvent.changeText(screen.getByPlaceholderText('500000'), '50000');
  const button = () => screen.getByRole('button', { name: 'Tạo lệnh rút tiền' });
  await waitFor(() => expect(button()).not.toBeDisabled());
  await fireEvent.press(button());
  await waitFor(() => expect(paymentApi.requestPayout).toHaveBeenCalledWith(expect.objectContaining({ amount: 50000 }), expect.any(String)));
  await waitFor(() => expect(screen.getByPlaceholderText('500000')).toHaveDisplayValue(''));
});

test('does not allow payout without a verified beneficiary', async () => {
  (paymentApi.getBeneficiaries as jest.Mock).mockResolvedValue({ result: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><PayoutSettingsScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByPlaceholderText('500000'), '100000');
  expect(await screen.findByText('Cần xác minh tài khoản ngân hàng trước khi rút tiền.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Tạo lệnh rút tiền' })).toBeDisabled();
  expect(paymentApi.requestPayout).not.toHaveBeenCalled();
});

test('replays an ambiguous payout after refreshed funds change, while a new payload still requires funds', async () => {
  (paymentApi.requestPayout as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'))
    .mockResolvedValueOnce({ result: { payoutId: 'p1', status: 'REQUESTED' } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}><PayoutSettingsScreen /></QueryClientProvider>);
  await fireEvent.press(await screen.findByText('VCB ? ****4567'));
  await fireEvent.changeText(screen.getByPlaceholderText('500000'), '100000');
  const button = () => screen.getByRole('button', { name: 'Tạo lệnh rút tiền' });
  await waitFor(() => expect(button()).not.toBeDisabled());
  await fireEvent.press(button());
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Lỗi', 'Network request failed'));
  const original = (paymentApi.requestPayout as jest.Mock).mock.calls[0];
  await act(async () => { client.setQueryData(qk.wallet(), { balance: 0, outstandingFee: 30000 }); });
  await waitFor(() => expect(button()).not.toBeDisabled());
  await fireEvent.changeText(screen.getByPlaceholderText('500000'), '200000');
  expect(button()).toBeDisabled();
  await fireEvent.press(button());
  expect(paymentApi.requestPayout).toHaveBeenCalledTimes(1);
  await fireEvent.changeText(screen.getByPlaceholderText('500000'), '100000');
  await waitFor(() => expect(button()).not.toBeDisabled());
  await fireEvent.press(button());
  await waitFor(() => expect(paymentApi.requestPayout).toHaveBeenCalledTimes(2));
  expect((paymentApi.requestPayout as jest.Mock).mock.calls[1]).toEqual(original);
  await waitFor(() => expect(screen.getByPlaceholderText('500000')).toHaveDisplayValue(''));
});
