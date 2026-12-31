import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  heldAmount, payoutError, paymentLink, readDeposit, reusableAttempt, shouldClearPayoutAttempt, shouldClearTopUpAttempt,
  topUpGateways, topUpReader,
} from "../src/features/finance/model.ts";
import { amendmentActions, amendmentBody, appointmentTime, googleLink, orderReceipt } from "../src/features/orders/workspace.ts";
import { addressPage, uploadFilesWith, validFiles } from "../src/features/settings/rules.ts";
import { toPackageBody } from "../src/features/service-form/serviceFormSync.js";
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

test("top-up idempotency key clears only on pre-reservation errors", () => {
  assert.equal(shouldClearTopUpAttempt({ status: 400, code: 3012 }), true);
  assert.equal(shouldClearTopUpAttempt({ status: 400, code: 3505 }), true);
  assert.equal(shouldClearTopUpAttempt({ status: 400 }), true);
  assert.equal(shouldClearTopUpAttempt({ status: 409, code: 3503 }), false);
  assert.equal(shouldClearTopUpAttempt({ status: 409, code: 3999 }), false);
  assert.equal(shouldClearTopUpAttempt({ status: 503, code: 3301 }), false);
  assert.equal(shouldClearTopUpAttempt({ status: 0 }), false);
});

test("payout idempotency key clears on pre-save rejections and key reuse", () => {
  assert.equal(shouldClearPayoutAttempt({ status: 409, code: 3708 }), true);
  assert.equal(shouldClearPayoutAttempt({ status: 409, code: 3706 }), true);
  assert.equal(shouldClearPayoutAttempt({ status: 409, code: 3402 }), true);
  assert.equal(shouldClearPayoutAttempt({ status: 400, code: 3702 }), true);
  assert.equal(shouldClearPayoutAttempt({ status: 422 }), true);
  assert.equal(shouldClearPayoutAttempt({ status: 500 }), false);
  assert.equal(shouldClearPayoutAttempt({ status: 0 }), false);
});

test("googleLink enforces exact HTTPS host with no embedded credentials", () => {
  assert.equal(googleLink("https://meet.google.com/abc-defg-hij", "meet.google.com"), "https://meet.google.com/abc-defg-hij");
  assert.equal(googleLink("https://accounts.google.com/o/oauth2/v2/auth?x=1", "accounts.google.com"), "https://accounts.google.com/o/oauth2/v2/auth?x=1");
  assert.equal(googleLink("http://meet.google.com/abc-defg-hij", "meet.google.com"), null);
  assert.equal(googleLink("https://meet.google.com.evil.test/abc", "meet.google.com"), null);
  assert.equal(googleLink("https://user:pass@meet.google.com/abc", "meet.google.com"), null);
  assert.equal(googleLink("not-a-url", "meet.google.com"), null);
});

test("amendmentBody, appointmentTime, and orderReceipt enforce order workspace contracts", () => {
  const current = { versionNo: 1, scope: "Logo v1", price: 100_000, durationDays: 3 };
  assert.equal(amendmentBody(current, { scope: "Logo v1", price: "100000", days: "3", reason: "No change" }), null);
  assert.equal(amendmentBody(current, { scope: "Logo v2", price: "", days: "", reason: "   " }), null);
  assert.equal(amendmentBody(current, { scope: "", price: "0", days: "", reason: "Invalid price" }), null);
  assert.equal(amendmentBody(current, { scope: "", price: "", days: "2.5", reason: "Invalid days" }), null);
  assert.deepEqual(
    amendmentBody(current, { scope: " Logo v2 ", price: "120000", days: "5", reason: " Extra work " }),
    { baseVersionNo: 1, newScope: "Logo v2", newPrice: 120_000, newDurationDays: 5, reason: "Extra work" },
  );
  assert.equal(appointmentTime("2026-12-21T10:00"), Date.parse("2026-12-21T03:00:00Z"));
  assert.deepEqual(orderReceipt({ result: { orderId: "o1", ok: true } }, "o1", "mismatch"), { orderId: "o1", ok: true });
  assert.throws(() => orderReceipt({ result: { orderId: "o2" } }, "o1", "mismatch"), /mismatch/);
});

test("validFiles, uploadFilesWith, and addressPage validate settings inputs and preserve errors", async () => {
  const ok = (name, size = 1024, type = "image/png") => ({ name, size, type });
  assert.equal(validFiles([ok("a.png"), ok("b.pdf", 1024, "application/pdf")], 3), true);
  assert.equal(validFiles([ok("a.png")], 5), false);
  assert.equal(validFiles([ok("empty.png", 0)]), false);
  assert.equal(validFiles([ok("huge.png", 10 * 1024 * 1024 + 1)]), false);
  assert.equal(validFiles([ok("bad.txt", 10, "text/plain")]), false);

  const err = Object.assign(new Error("Bad signature"), { code: 1044, status: 400 });
  const a = ok("a.png");
  const b = ok("b.png");
  const calls = [];
  const failed = await uploadFilesWith([a, b], "g1", () => "g1", async (file) => {
    calls.push(file.name);
    if (file === b) throw err;
    return { ok: true };
  });
  assert.deepEqual(calls, ["a.png", "b.png"]);
  assert.equal(failed.length, 1);
  assert.equal(failed[0].file, b);
  assert.equal(failed[0].error, err);
  await assert.rejects(() => uploadFilesWith([a], "g1", () => "g2", async () => ({})), /Session changed/);

  assert.deepEqual(addressPage({ result: { data: [{ id: "1" }], totalPages: 1, totalElements: 1 } }).data, [{ id: "1" }]);
  assert.deepEqual(addressPage({ data: [], totalPages: 0, totalElements: 0 }).data, []);
  assert.throws(() => addressPage({ result: { items: [] } }), /Invalid address page/);
});

test("toPackageBody explicitly sends null when clearing duration or revision terms", () => {
  assert.deepEqual(
    toPackageBody({ title: "Basic", desc: "Desc", price: 100_000, days: "", minutes: "60", rev: "Unlimited" }, "DIGITAL"),
    { name: "Basic", description: "Desc", price: 100_000, currency: "VND", deliveryDay: null, durationMinute: null, revisionLimit: null },
  );
  assert.deepEqual(
    toPackageBody({ title: "Visit", desc: "Desc", price: 100_000, days: "3", minutes: "", rev: "" }, "ONSITE"),
    { name: "Visit", description: "Desc", price: 100_000, currency: "VND", deliveryDay: null, durationMinute: null, revisionLimit: null },
  );
});

test("OrderPayPage passes cash flag to every OrderStatusBadge", () => {
  const source = readFileSync(new URL("../src/features/payment/OrderPayPage.tsx", import.meta.url), "utf8");
  const badges = source.match(/<OrderStatusBadge\b[^>]*\/>/g) ?? [];
  assert.equal(badges.length, 2);
  for (const tag of badges) {
    assert.match(tag, /cash=\{.*\.paymentMethod === "CASH"\}/);
  }
});

test("top-up gateway list follows the server and falls back to VNPAY", () => {
  assert.deepEqual(topUpGateways(["VNPAY", "MOMO", "MOCK"], false), ["VNPAY", "MOMO"]);
  assert.deepEqual(topUpGateways(["VNPAY", "MOCK"], true), ["VNPAY", "MOCK"]);
  assert.deepEqual(topUpGateways(undefined, true), ["VNPAY"]);
  assert.deepEqual(topUpGateways([], true), []);
});

test("payment method is part of the top-up idempotency identity", () => {
  const old = { key: "k1", amount: 20_000, gateway: "VNPAY" };
  const same = { amount: 20_000, gateway: "VNPAY", paymentMethod: "QR" };
  assert.equal(reusableAttempt(old, same), old);
  assert.equal(reusableAttempt(old, { ...same, paymentMethod: "ATM_CARD" }), null);
  assert.equal(reusableAttempt({ ...old, paymentMethod: "INTL_CARD" }, same), null);
  const data = new Map();
  globalThis.sessionStorage = { getItem: (k) => data.get(k) ?? null };
  try {
    data.set("a", JSON.stringify(old));
    data.set("b", JSON.stringify({ ...old, paymentMethod: "ATM_CARD" }));
    data.set("c", JSON.stringify({ ...old, paymentMethod: "CRYPTO" }));
    assert.deepEqual(readDeposit("a"), old);
    assert.equal(readDeposit("b").paymentMethod, "ATM_CARD");
    assert.equal(readDeposit("c"), null);
  } finally { delete globalThis.sessionStorage; }
});

test("pending top-ups sync on arrival, then at most every 12 seconds, and fall back to GET", async () => {
  let time = 0;
  let status = "PENDING";
  let failing = false;
  const calls = [];
  const read = topUpReader(
    async () => { calls.push("get"); return { status }; },
    async () => { calls.push("sync"); if (failing) throw new Error(); return { status }; },
    () => time,
  );
  await read();
  time = 2_500; await read();
  time = 12_000; await read();
  time = 13_000; await read(true);
  assert.deepEqual(calls.splice(0), ["get", "sync", "get", "sync", "sync"]);
  failing = true; time = 30_000;
  assert.deepEqual(await read(), { status: "PENDING" });
  assert.deepEqual(calls.splice(0), ["sync", "get"]);
  status = "SUCCEEDED"; time = 32_000; await read();
  time = 60_000; await read(true);
  assert.deepEqual(calls, ["get", "get"]);
});
