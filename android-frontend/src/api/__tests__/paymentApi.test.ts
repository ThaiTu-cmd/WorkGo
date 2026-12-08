import { http } from '../client';
import { paymentApi } from '../paymentApi';

jest.mock('../client', () => ({ http: { get: jest.fn(), post: jest.fn() } }));

beforeEach(() => jest.clearAllMocks());

test('wallet order payment uses the order ID as its server idempotency scope', async () => {
  await paymentApi.payOrder('o1');
  expect(http.post).toHaveBeenCalledWith('/payment/wallet/orders/o1/pay');
});

test('read endpoints', async () => {
  await paymentApi.getPayment('p1');
  await paymentApi.getPaymentsOfOrder('o1');
  await paymentApi.getEscrow('o1');
  expect(http.get).toHaveBeenNthCalledWith(1, '/payment/payments/p1');
  expect(http.get).toHaveBeenNthCalledWith(2, '/payment/payments', { params: { orderId: 'o1' } });
  expect(http.get).toHaveBeenNthCalledWith(3, '/payment/escrows/orders/o1');
});

test('simulateMock settles a MOCK payment through the dev endpoint', async () => {
  await paymentApi.simulateMock('PAY-1', true);
  await paymentApi.simulateMock('PAY-1', false);
  expect(http.post).toHaveBeenNthCalledWith(1, '/payment/dev/payments/PAY-1/success');
  expect(http.post).toHaveBeenNthCalledWith(2, '/payment/dev/payments/PAY-1/fail');
});

test('wallet and payout endpoints call the correct payment-service routes', async () => {
  await paymentApi.getWallet();
  await paymentApi.getTopUps();
  await paymentApi.getPayouts();
  await paymentApi.getFees();
  await paymentApi.createTopUp({ amount: 100000, gateway: 'VNPAY' }, 'key-topup');
  await paymentApi.getTopUp('top-1');
  await paymentApi.requestPayout({ amount: 500000, bankCode: 'VCB', accountName: 'TRAN HUU TRUNG', accountNumber: '0071001234567', verifiedBeneficiaryId: 'beneficiary-1' }, 'key-payout');

  expect(http.get).toHaveBeenCalledWith('/payment/wallet');
  expect(http.get).toHaveBeenCalledWith('/payment/wallet/top-ups');
  expect(http.get).toHaveBeenCalledWith('/payment/wallet/payouts');
  expect(http.get).toHaveBeenCalledWith('/payment/wallet/fees');
  expect(http.post).toHaveBeenCalledWith(
    '/payment/wallet/top-ups',
    { amount: 100000, gateway: 'VNPAY' },
    { headers: { 'Idempotency-Key': 'key-topup' } }
  );
  expect(http.get).toHaveBeenCalledWith('/payment/wallet/top-ups/top-1');
  expect(http.post).toHaveBeenCalledWith(
    '/payment/wallet/payouts',
    { amount: 500000, bankCode: 'VCB', accountName: 'TRAN HUU TRUNG', accountNumber: '0071001234567', verifiedBeneficiaryId: 'beneficiary-1' },
    { headers: { 'Idempotency-Key': 'key-payout' } }
  );
});
