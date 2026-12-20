import assert from "node:assert/strict";
import test from "node:test";
import { heldAmount, payoutError, paymentLink } from "../src/features/finance/model.ts";
import { amendmentActions } from "../src/features/orders/workspace.ts";
import { orderPaymentDeadline } from "../src/marketplace/api/paymentApi.js";
import { legacyRedirectPath, matchPath, routeAccess } from "../src/lib/routes.ts";

test("finance and reviews preserve legacy links and account route access", () => {
  const url = new URL(legacyRedirectPath("en", new URLSearchParams("page=payment-gateway&amount=20000&topUpId=topup-1")), "https://workgo.test");
  assert.equal(url.pathname, "/en/finance");
  assert.equal(url.searchParams.get("topUpId"), "topup-1");
  assert.equal(url.searchParams.get("amount"), "20000");
  assert.equal(matchPath("/reviews")?.page, "review-form");
  assert.equal(routeAccess("review-form"), "auth");
  assert.equal(routeAccess("security-settings"), "auth");
  assert.equal(routeAccess("client-profile", { userId: "id" }), "public");
});

test("held amount excludes released and refunded amounts", () => {
  const escrow = { heldAmount: 100_000, releasedAmount: 25_000, refundedAmount: 10_000 };
  assert.equal(heldAmount({ ...escrow, status: "PARTIALLY_REFUNDED" }), 65_000);
  assert.equal(heldAmount({ ...escrow, status: "RELEASED" }), 0);
});

test("payout policy checks the fee balance and Vietnam date boundary", () => {
  const wallet = { balance: 10_000_000, outstandingFee: 0 };
  const now = new Date("2026-12-20T17:05:00Z");
  const payout = { status: "REQUESTED", amount: 5_000_000, createdAt: "2026-12-20T17:00:00Z" };
  assert.equal(payoutError(50_000, { ...wallet, outstandingFee: 5_000 }, [], now), "hasDebt");
  assert.equal(payoutError(50_000, wallet, [payout], now), "dailyLimit");
  assert.equal(payoutError(50_000, wallet, [{ ...payout, createdAt: "2026-12-20T16:59:59Z" }], now), undefined);
  assert.equal(payoutError(50_000, wallet, [{ ...payout, status: "CANCELLED" }], now), undefined);
});

test("MOCK top-ups never send the browser to a hosted provider", () => {
  const row = { status: "PENDING", paymentUrl: "https://example.test/pay" };
  assert.equal(paymentLink({ ...row, gateway: "MOCK" }), undefined);
  assert.equal(paymentLink({ ...row, gateway: "VNPAY" }), row.paymentUrl);
});

test("payment deadline uses the server deadline and supports old orders", () => {
  const providerAcceptedAt = "2026-12-20T10:00:00Z";
  const payableUntil = "2026-12-20T10:12:00Z";
  assert.equal(orderPaymentDeadline({ providerAcceptedAt, payableUntil }), payableUntil);
  assert.equal(orderPaymentDeadline({ providerAcceptedAt }), "2026-12-20T10:30:00.000Z");
  assert.equal(orderPaymentDeadline({}), null);
});

test("only the client can pay a positive amendment delta and stale proposals cannot be acted on", () => {
  const order = { orderStatus: "IN_PROGRESS" };
  const current = { versionNo: 2, price: 50_000, inputRequirements: {} };
  const proposal = { status: "AWAITING_PAYMENT", baseVersionNo: 2, newPrice: 60_000 };
  assert.equal(amendmentActions(order, "CLIENT", current, proposal).settle, true);
  assert.equal(amendmentActions(order, "PROVIDER", current, proposal).settle, false);
  assert.equal(amendmentActions(order, "CLIENT", { ...current, versionNo: 3 }, proposal).settle, false);
});
