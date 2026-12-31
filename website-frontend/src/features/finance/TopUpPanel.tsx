"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { LoadingState } from "@/components/ui/States";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import {
  MOCK_PAYMENT_ENABLED, newIdempotencyKey, paymentApi, paymentErrorMessage, TOP_UP_MINIMUM_VND,
} from "@/marketplace/api/paymentApi";
import { refreshFunds, result, useFinanceId, useWallet } from "./api";
import {
  clearAttempt, paymentLink, readDeposit, reusableAttempt, saveAttempt, shouldClearTopUpAttempt, simulated,
  TOP_UP_METHODS, topUpGateways, topUpReader, type DepositAttempt, type TopUp,
} from "./model";
import { AmountField, Summary } from "./TransferFields";
import styles from "./Finance.module.css";

type Props = {
  initialTopUpId?: string;
  initialAmount?: string;
  requiredAmount?: number;
  currentBalance?: number;
  onTrackTopUp?: (id?: string) => void;
  onSuccess?: () => void;
};
const terminal = (row?: TopUp) => row?.status === "SUCCEEDED" || row?.status === "FAILED";
const gatewayLabel = (value: string) => value === "MOMO" ? "MoMo" : value;

export default function TopUpPanel(props: Props) {
  const id = useFinanceId();
  return <Panel key={id + ":" + (props.initialTopUpId ?? "")} {...props} userId={id} />;
}

function Panel({ userId, initialAmount, initialTopUpId, requiredAmount, currentBalance, onTrackTopUp, onSuccess }: Props & { userId: string }) {
  const t = useTranslations("finance");
  const order = useTranslations("orderWallet");
  const wallet = useWallet();
  const client = useQueryClient();
  const embedded = requiredAmount != null;
  const storageKey = "workgo.topup.pending:" + userId;
  const [saved] = useState(() => readDeposit(storageKey));
  const attempt = useRef(saved);
  const [topUpId, setTopUpId] = useState(initialTopUpId || saved?.topUpId);
  const defaultAmount = embedded ? Math.max(TOP_UP_MINIMUM_VND, requiredAmount - (currentBalance ?? 0))
    : initialAmount && /^\d+$/.test(initialAmount) ? initialAmount : 500_000;
  const [amount, setAmount] = useState(String(saved?.amount ?? defaultAmount));
  const [choice, setGateway] = useState(saved?.gateway ?? "");
  const [method, setMethod] = useState(saved?.paymentMethod ?? "QR");
  const [error, setError] = useState("");
  const [minimum, setMinimum] = useState(false);
  const [uncertain, setUncertain] = useState(!!saved && !saved.topUpId);
  const submitting = useRef(false);
  const list = useQuery({
    queryKey: ["payment", "top-up-gateways", userId],
    queryFn: async () => result<string[]>(await paymentApi.getTopUpGateways()),
    enabled: !!userId && !topUpId,
    retry: false,
    meta: { silent: true },
  });
  const loadingGateways = list.isPending && !list.isError;
  const gateways = loadingGateways ? [] : topUpGateways(list.data, MOCK_PAYMENT_ENABLED);
  // Lenh dang cho xac nhan giu nguyen cong cua no, ke ca khi cong khong con trong danh sach.
  const gateway = uncertain || gateways.includes(choice) ? choice : gateways[0] ?? "";
  const usable = uncertain ? gateway !== "MOCK" || MOCK_PAYMENT_ENABLED : gateways.includes(gateway);

  function track(next?: string) {
    setTopUpId(next);
    if (onTrackTopUp) return onTrackTopUp(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("topUpId", next);
    else url.searchParams.delete("topUpId");
    window.history.replaceState(window.history.state, "", url);
  }

  const create = useMutation({
    meta: { silent: true },
    retry: false,
    mutationFn: async (request: DepositAttempt) => {
      const row = result<TopUp>(await paymentApi.createTopUp({
        amount: request.amount, gateway: request.gateway, paymentMethod: request.paymentMethod ?? "QR",
      }, request.key));
      if (!row.topUpId || row.gateway !== request.gateway || row.amount !== request.amount) throw new Error();
      return row;
    },
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current || !usable || !userId) return;
    const value = Number(amount);
    if (!Number.isSafeInteger(value) || value < TOP_UP_MINIMUM_VND) return setMinimum(true);
    const next = { amount: value, gateway, paymentMethod: gateway === "VNPAY" ? method : "QR" as const };
    const request = reusableAttempt(attempt.current, next) ?? { key: newIdempotencyKey(), ...next };
    // Lenh vua gui phai giu nguyen cong tren man hinh neu ket qua chua ro.
    setGateway(gateway);
    attempt.current = request;
    try { saveAttempt(storageKey, request); }
    catch { setError(t("storageError")); return; }
    submitting.current = true;
    setError("");
    try {
      const row = await create.mutateAsync(request);
      const tracked = { ...request, topUpId: row.topUpId };
      attempt.current = tracked;
      try { saveAttempt(storageKey, tracked); } catch { /* Original key is already saved. */ }
      track(row.topUpId);
      setUncertain(false);
      void client.invalidateQueries({ queryKey: ["finance", userId, "history"] });
      const href = paymentLink(row);
      if (href) window.location.assign(href);
    } catch (err) {
      const { code, status } = err as { code?: number; status?: number };
      if (shouldClearTopUpAttempt({ code, status })) {
        clearAttempt(storageKey, request.key);
        attempt.current = null;
        setUncertain(false);
      } else {
        setUncertain(true);
      }
      setError(code === 3505 ? order("topUpLimits") : code === 3301 ? order("gatewayUnavailable")
        : code ? paymentErrorMessage(err) : order("topUpUnavailable"));
    } finally {
      submitting.current = false;
    }
  }

  function reset() {
    if (attempt.current?.topUpId === topUpId) {
      clearAttempt(storageKey, attempt.current!.key);
      attempt.current = null;
    }
    setAmount(String(defaultAmount));
    setError("");
    setMinimum(false);
    track();
  }

  if (topUpId) {
    return <TopUpStatus key={topUpId} id={topUpId} userId={userId} embedded={embedded}
      storageKey={storageKey} onSuccess={onSuccess} onReset={reset} />;
  }
  if (!embedded && wallet.isPending) return <LoadingState />;
  if (!embedded && wallet.isError) return <ApiErrorState error={wallet.error} onRetry={wallet.refetch} retrying={wallet.isFetching} />;

  const form = (
    <form className={styles.stack} onSubmit={submit}>
      <h2 className={styles.heading}>{t("depositTitle")}</h2>
      {uncertain && <p role="status" className={styles.warning}>{t("retrySame")}</p>}
      <AmountField value={amount} disabled={create.isPending || uncertain} error={minimum ? t("depositHint") : undefined}
        onChange={next => { setAmount(next); setMinimum(false); setError(""); }} />
      <fieldset className={styles.gateways} disabled={create.isPending || uncertain}>
        <legend>{t("gateway")}</legend>
        <div className={styles.actions}>
          {loadingGateways && !uncertain ? <Skeleton width={96} height={40} /> : (uncertain ? [gateway] : gateways).map(key => (
            <Button key={key} variant={gateway === key ? "dark" : "secondary"} aria-pressed={gateway === key}
              onClick={() => { setGateway(key); setError(""); }}>{gatewayLabel(key)}</Button>
          ))}
        </div>
      </fieldset>
      {!uncertain && !loadingGateways && !gateways.length && <p className={styles.warning} role="status">{t("topUpClosed")}</p>}
      {gateway === "VNPAY" && (
        <fieldset className={styles.gateways} disabled={create.isPending || uncertain}>
          <legend>{order("method")}</legend>
          <div className={styles.actions}>
            {TOP_UP_METHODS.map(key => (
              <Button key={key} variant={method === key ? "dark" : "secondary"} aria-pressed={method === key}
                onClick={() => { setMethod(key); setError(""); }}>{t("methods." + key)}</Button>
            ))}
          </div>
        </fieldset>
      )}
      {gateway === "MOCK" && <p className={styles.note}>{t("mockHint")}</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <Button type="submit" variant="dark" loading={create.isPending} disabled={!usable || !userId}>
        {uncertain ? order("checkTopUp") : t("continue")}
      </Button>
    </form>
  );
  return embedded ? <Card>{form}</Card> : (
    <div className={styles.columns}>{form}{wallet.data && <Summary wallet={wallet.data} value={amount} />}</div>
  );
}

type StatusProps = {
  id: string; userId: string; storageKey: string; embedded: boolean; onReset: () => void; onSuccess?: () => void;
};

function TopUpStatus({ id, userId, storageKey, embedded, onReset, onSuccess }: StatusProps) {
  const t = useTranslations("finance");
  const order = useTranslations("orderWallet");
  const locale = useLocale();
  const client = useQueryClient();
  const done = useRef(false);
  const force = useRef(false);
  const [read] = useState(() => {
    const checked = (response: unknown) => {
      const row = result<TopUp>(response);
      if (row.topUpId !== id || !row.status) throw new Error();
      return row;
    };
    return topUpReader(
      async () => checked(await paymentApi.getTopUp(id)),
      async () => checked(await paymentApi.syncTopUp(id)),
    );
  });
  const query = useQuery({
    queryKey: ["finance", userId, "topUp", id],
    queryFn: async () => {
      if (!/^[\w-]+$/.test(id)) throw new Error();
      const forced = force.current;
      force.current = false;
      return read(forced);
    },
    retry: false,
    staleTime: 0,
    meta: { silent: true },
    refetchInterval: ({ state }) => terminal(state.data) || state.error ||
      state.dataUpdateCount >= 20 ? false : 2500,
  });
  const row = query.data;
  const mock = useMutation({
    mutationFn: (success: boolean) => paymentApi.simulateMockTopUp(row!.topUpCode, success),
    meta: { silent: true },
    retry: false,
    onSettled: async () => { await query.refetch(); },
  });
  useEffect(() => {
    if (!row || !terminal(row) || done.current) return;
    done.current = true;
    const saved = readDeposit(storageKey);
    if (saved?.topUpId === id) clearAttempt(storageKey, saved.key);
    void refreshFunds(client, userId);
    if (row.status === "SUCCEEDED" && !simulated(row)) onSuccess?.();
  }, [row, storageKey, id, client, userId, onSuccess]);

  if (query.isPending) return <LoadingState size="inline" />;
  const href = row && paymentLink(row);
  const state = query.isError || row?.status === "UNKNOWN" ? "unknown"
    : row?.status === "SUCCEEDED" ? "success" : row?.status === "FAILED" ? "failed" : "pending";
  return (
    <Card className={`${styles.stack} ${styles.result}`}>
      <h2 className={styles.heading} role="status">{t("result." + state)}</h2>
      {row && <dl className={styles.details}>
        <div><dt>{t("reference")}</dt><dd>{row.topUpCode || id}</dd></div>
        <div><dt>{gatewayLabel(row.gateway)}</dt><dd>{formatVnd(row.amount, locale)}</dd></div>
      </dl>}
      {row && simulated(row) && <p className={styles.note}>{t("mockHint")}</p>}
      {state === "unknown" && <p className={styles.warning}>{t("unknownHint")}</p>}
      {mock.isError && <p role="alert" className={styles.error}>{paymentErrorMessage(mock.error)}</p>}
      <div className={styles.actions}>
        {state === "pending" && href && <Button variant="dark" asChild><a href={href}>{order("openTopUpGateway")}</a></Button>}
        {state === "pending" && MOCK_PAYMENT_ENABLED && row?.gateway === "MOCK" && row.topUpCode && <>
          <Button variant="dark" disabled={mock.isPending} onClick={() => mock.mutate(true)}>{t("mockSuccess")}</Button>
          <Button variant="secondary" disabled={mock.isPending} onClick={() => mock.mutate(false)}>{t("mockFail")}</Button>
        </>}
        {!terminal(row) || query.isError ? (
          <Button variant="secondary" loading={query.isFetching} onClick={() => { force.current = true; void query.refetch(); }}>{order("checkTopUp")}</Button>
        ) : (
          <Button variant="secondary" onClick={onReset}>{state === "success" ? order("topUpMore") : t("retry")}</Button>
        )}
        {!embedded && <Button variant="dark" asChild><Link href={localizedPagePath(locale, "finance")}>{t("back")}</Link></Button>}
      </div>
    </Card>
  );
}
