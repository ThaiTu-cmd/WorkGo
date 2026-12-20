"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { LoadingState } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { classifyApiError } from "@/lib/api/errors";
import { formatVnd } from "@/lib/format";
import { newIdempotencyKey, paymentApi, paymentErrorMessage } from "@/marketplace/api/paymentApi";
import { checkedPayout, receipt, refreshFunds, result, useFinanceId } from "./api";
import {
  clearAttempt, maskedBank, payoutError, readPayout, saveAttempt, shouldClearPayoutAttempt,
  type Bank, type Payout, type PayoutAttempt, type Wallet,
} from "./model";
import History from "./History";
import { AmountField, PayDebt, Summary } from "./TransferFields";
import styles from "./Finance.module.css";

export default function PayoutPanel({ wallet }: { wallet: Wallet }) {
  const id = useFinanceId();
  const storageKey = "workgo.payout.pending:" + id;
  const client = useQueryClient();
  const p = useTranslations("payout");
  const data = useQuery({
    queryKey: ["finance", id, "history", "withdrawals"],
    queryFn: async () => {
      const saved = readPayout(storageKey);
      // A missing receipt permits a replay with the same key. Other errors block submission.
      const restored = saved && await receipt(saved);
      const [verified, history] = await Promise.all([paymentApi.getBeneficiaries(), paymentApi.getPayouts()]);
      const banks = result<Bank[]>(verified);
      const payouts = result<Payout[]>(history);
      const missing = saved && !restored && !banks.some(bank => bank.id === saved.verifiedBeneficiaryId);
      if (saved && (restored || missing)) clearAttempt(storageKey, saved.key);
      if (restored) void client.invalidateQueries({ queryKey: ["payment", "wallet"] });
      return {
        banks, payouts: restored ? [restored, ...payouts.filter(item => item.payoutId !== restored.payoutId)] : payouts,
        pending: restored || missing ? null : saved, restored, missing,
      };
    },
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    meta: { silent: true },
  });

  if (data.isPending) return <LoadingState />;
  if (data.isError) return <ApiErrorState error={data.error} onRetry={data.refetch} retrying={data.isFetching} />;
  const { banks, payouts, pending, restored, missing } = data.data;
  return (
    <>
      {restored && <p role="status">{p("requested", { p0: restored.payoutCode ?? restored.payoutId })}</p>}
      <WithdrawForm
        key={`${pending?.key ?? "new"}:${missing ? "missing" : "ok"}:${restored?.payoutId ?? ""}`}
        wallet={wallet} banks={banks} history={payouts} saved={pending} storageKey={storageKey} missing={!!missing}
      />
      <History payouts={payouts} />
    </>
  );
}

type FormProps = {
  wallet: Wallet;
  banks: Bank[];
  history: Payout[];
  saved: PayoutAttempt | null;
  storageKey: string;
  missing: boolean;
};

function WithdrawForm({ wallet, banks, history, saved, storageKey, missing }: FormProps) {
  const t = useTranslations("finance");
  const p = useTranslations("payout");
  const bankText = useTranslations("bankVerification");
  const apiErrors = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const client = useQueryClient();
  const id = useFinanceId();
  const [bankId, setBankId] = useState(saved?.verifiedBeneficiaryId ?? "");
  const [amount, setAmount] = useState(String(saved?.amount ?? ""));
  const [review, setReview] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState(saved);
  const [error, setError] = useState(missing ? t("missingBank") : "");
  const submitting = useRef(false);
  const bank = banks.find(item => item.id === bankId);
  const blocked = wallet.outstandingFee > 0;
  const validation = payoutError(Number(amount), wallet, history);
  const send = useMutation({
    meta: { silent: true },
    retry: false,
    mutationFn: async (request: PayoutAttempt) => {
      if (pending) {
        const previous = await receipt(request);
        if (previous) return previous;
      }
      if (!bank || validation) throw new Error();
      const response = await paymentApi.requestPayout({
        amount: request.amount, bankCode: bank.bankCode, accountName: bank.accountName,
        accountNumber: bank.accountNumber, verifiedBeneficiaryId: bank.id,
      }, request.key);
      return checkedPayout(response, request);
    },
    onSuccess: async (payout, request) => {
      clearAttempt(storageKey, request.key);
      setPending(null);
      setAmount("");
      setReview(false);
      toast.show({ tone: "success", message: p("requested", { p0: payout.payoutCode ?? payout.payoutId }) });
      await refreshFunds(client, id);
    },
    onError: async (err, request) => {
      const { code, status } = err as { code?: number; status?: number };
      if (shouldClearPayoutAttempt({ code, status })) {
        clearAttempt(storageKey, request.key);
        setPending(null);
      }
      setReview(false);
      setError(code === 3702 ? p("dailyLimit") : code === 3703 ? p("hasDebt") : code === 3402 ? p("insufficient")
        : code ? paymentErrorMessage(err)
        : classifyApiError(err).kind === "network" ? apiErrors("network")
        : p("invalidResponse"));
      await refreshFunds(client, id);
    },
    onSettled: () => { submitting.current = false; },
  });

  function confirm() {
    if (!bank || !id || validation || submitting.current) return;
    const request = pending ?? { key: newIdempotencyKey(), amount: Number(amount), verifiedBeneficiaryId: bank.id };
    try { saveAttempt(storageKey, request); }
    catch { setReview(false); setError(t("storageError")); return; }
    submitting.current = true;
    setPending(request);
    setError("");
    send.mutate(request);
  }

  const locked = send.isPending || !!pending;
  return (
    <div className={styles.columns}>
      <form className={styles.stack} onSubmit={event => {
        event.preventDefault();
        if (validation) return setError(p(validation));
        if (bank && !send.isPending) setReview(true);
      }}>
        <h2 className={styles.heading}>{p("requestTitle")}</h2>
        {blocked && <div className={styles.warning} role="status">{p("hasDebt")} <PayDebt amount={wallet.outstandingFee} /></div>}
        {pending && !send.isPending && <p className={styles.warning}>{t("retrySame")}</p>}
        {banks.length ? (
          <Select label={t("destination")} name="beneficiary" value={bankId} disabled={locked}
            placeholder={t("chooseBank")} options={banks.map(item => ({ value: item.id, label: maskedBank(item) + " · " + item.accountName }))}
            onChange={event => { setBankId(event.target.value); setError(""); }} />
        ) : <p className={styles.note}>{p("noAccounts")}</p>}
        <button className={styles.link} type="button" disabled={locked} onClick={() => setAdding(true)}>{p("addBtn")}</button>
        <AmountField payout value={amount} disabled={locked} onChange={next => { setAmount(next); setError(""); }} />
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <Button variant="dark" type="submit" loading={send.isPending} disabled={!id || blocked || !bank}>{t("review")}</Button>
      </form>
      <Summary payout wallet={wallet} value={amount} />
      <Modal open={adding} onOpenChange={setAdding} title={bankText("title")}>
        <VerifyBank onVerified={async verified => {
          await client.invalidateQueries({ queryKey: ["finance", id, "history", "withdrawals"] });
          setBankId(verified.id);
          setAdding(false);
          setError("");
          toast.show({ tone: "success", message: p("addSuccess") });
        }} />
      </Modal>
      <Modal open={review} onOpenChange={setReview} title={t("confirmTitle")} dismissible={!send.isPending}
        footer={<>
          <Button variant="secondary" disabled={send.isPending} onClick={() => setReview(false)}>{t("edit")}</Button>
          <Button variant="dark" loading={send.isPending} disabled={!!validation || !bank} onClick={confirm}>{t("confirm")}</Button>
        </>}>
        {bank && <dl className={styles.details}>
          <div><dt>{t("bank")}</dt><dd>{maskedBank(bank)}</dd></div>
          <div><dt>{t("owner")}</dt><dd>{bank.accountName}</dd></div>
          <div className={styles.total}><dt>{t("payoutAmount")}</dt><dd>{formatVnd(amount, locale)}</dd></div>
        </dl>}
        {validation && <p role="alert" className={styles.error}>{p(validation)}</p>}
      </Modal>
    </div>
  );
}

function VerifyBank({ onVerified }: { onVerified: (bank: Bank) => Promise<void> }) {
  const t = useTranslations("bankVerification");
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const verify = useMutation({
    meta: { silent: true },
    retry: false,
    mutationFn: async (data: FormData) => {
      const bankCode = String(data.get("bankCode")).trim();
      const accountNumber = String(data.get("accountNumber")).trim();
      const accountName = String(data.get("accountName")).trim().toUpperCase();
      const payload = JSON.stringify({ bankCode, accountNumber, accountName });
      if (attempt.current?.payload !== payload) attempt.current = { payload, id: crypto.randomUUID() };
      const id = attempt.current.id;
      const verified = result<Bank>(await paymentApi.verifyBeneficiary({ verifiedBeneficiaryId: id, bankCode, accountNumber, accountName }));
      if (verified.id !== id || verified.bankCode !== bankCode || verified.accountNumber !== accountNumber ||
        verified.accountName !== accountName) throw new Error();
      return verified;
    },
    onSuccess: onVerified,
  });
  return (
    <form onSubmit={event => {
      event.preventDefault();
      if (!verify.isPending) verify.mutate(new FormData(event.currentTarget));
    }}>
      <fieldset className={styles.stack} disabled={verify.isPending}>
        <p className={styles.note}>{t("description")}</p>
        <Input required name="bankCode" label={t("bankCode")} pattern="[A-Za-z0-9_\-]{2,30}" maxLength={30} />
        <Input required name="accountNumber" label={t("accountNumber")} inputMode="numeric"
          pattern="[0-9]{8,19}" maxLength={19} autoComplete="off" />
        <Input required name="accountName" label={t("accountName")} minLength={2} maxLength={255} autoComplete="off" />
        {verify.isError && <p className={styles.error} role="alert">
          {(verify.error as { code?: number }).code === 3721 ? t("rateLimited") : t("failed")}
        </p>}
        <Button type="submit" variant="dark" loading={verify.isPending}>{t("verify")}</Button>
      </fieldset>
    </form>
  );
}
