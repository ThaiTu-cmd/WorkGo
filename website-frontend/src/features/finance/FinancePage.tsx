"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";
import RequireAuth from "@/components/layout/RequireAuth";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { loadHolds, useFinanceId, useWallet } from "./api";
import type { Wallet } from "./model";
import History from "./History";
import PayoutPanel from "./PayoutPanel";
import TopUpPanel from "./TopUpPanel";
import { PayDebt } from "./TransferFields";
import styles from "./Finance.module.css";

type Props = { tab?: string; amount?: string; topUpId?: string };
const tabs = ["wallet", "deposit", "payout"] as const;

export default function FinancePage(props: Props) {
  const id = useFinanceId();
  return <RequireAuth><Finance key={id} {...props} /></RequireAuth>;
}

function Finance({ tab, amount, topUpId }: Props) {
  const t = useTranslations("finance");
  const locale = useLocale();
  const active = topUpId ? "deposit" : tab === "payout" || tab === "deposit" ? tab : "wallet";
  return (
    <div className={`wg-container ${styles.page}`}>
      <h1>{t("title")}</h1>
      <nav aria-label={t("title")} className={styles.tabs}>
        {tabs.map(key => (
          <Link key={key} href={localizedPagePath(locale, "finance", { tab: key })} scroll={false}
            aria-current={key === active ? "page" : undefined}>{t(key)}</Link>
        ))}
      </nav>
      {active === "deposit" ? (
        <TopUpPanel key={amount} initialAmount={amount} initialTopUpId={topUpId} />
      ) : <WalletTab payout={active === "payout"} />}
    </div>
  );
}

function WalletTab({ payout }: { payout: boolean }) {
  const wallet = useWallet();
  if (wallet.isPending) return <LoadingState />;
  if (wallet.isError) return <ApiErrorState error={wallet.error} onRetry={wallet.refetch} retrying={wallet.isFetching} />;
  if (payout) return <PayoutPanel wallet={wallet.data} />;
  return <><Overview wallet={wallet.data} /><History /></>;
}

function Overview({ wallet }: { wallet: Wallet }) {
  const t = useTranslations("finance");
  const locale = useLocale();
  const id = useFinanceId();
  const { isProvider } = useSession();
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const holds = useQuery({
    queryKey: ["finance", id, "holds", isProvider],
    queryFn: ({ signal }) => loadHolds(isProvider, signal),
    enabled: open,
    retry: false,
    meta: { silent: true },
  });
  const cash = (amount?: number) => hidden ? "••••••" : amount == null ? "—" : formatVnd(amount, locale);
  return (
    <section className={styles.balances} aria-label={t("wallet")}>
      <div className={styles.stat}>
        <div className={styles.statName}>
          {t("available")}
          <button type="button" aria-label={t(hidden ? "show" : "hide")} onClick={() => setHidden(!hidden)}>
            {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
        <strong>{cash(wallet.balance)}</strong>
        <div className={styles.actions}>
          <Button asChild variant="dark"><Link href={localizedPagePath(locale, "finance", { tab: "deposit" })}>{t("deposit")}</Link></Button>
          <Button asChild variant="secondary"><Link href={localizedPagePath(locale, "finance", { tab: "payout" })}>{t("payout")}</Link></Button>
        </div>
      </div>
      <div className={styles.stat}>
        <div className={styles.statName}>{t("held")}</div>
        {(wallet.heldBalance ?? holds.data?.total) != null && <strong>{cash(wallet.heldBalance ?? holds.data?.total)}</strong>}
        <div><button className={styles.link} type="button" onClick={() => setOpen(true)}>{t("viewHolds")}</button></div>
      </div>
      <div className={styles.stat}>
        <div className={styles.statName}>{t("debt")}</div>
        <strong>{cash(wallet.outstandingFee)}</strong>
        <div>{wallet.outstandingFee > 0 ? <PayDebt amount={wallet.outstandingFee} /> : <p className={styles.note}>{t("paid")}</p>}</div>
      </div>
      <Modal open={open} onOpenChange={setOpen} title={t("held")}>
        {holds.isPending ? <LoadingState size="inline" /> : holds.isError ? (
          <ApiErrorState size="inline" error={holds.error} onRetry={holds.refetch} retrying={holds.isFetching} />
        ) : !holds.data.holds.length ? <EmptyState size="inline" title={t("noHolds")} /> : (
          <dl className={styles.details}>
            {holds.data.holds.map(row => (
              <div key={row.orderId}>
                <dt><Link className={styles.link} href={localizedPagePath(locale, "orders", { orderId: row.orderId })}>
                  {row.title || row.orderId}
                </Link></dt>
                <dd>{cash(row.amount)}</dd>
              </div>
            ))}
            <div className={styles.total}><dt>{t("total")}</dt><dd>{cash(holds.data.total)}</dd></div>
          </dl>
        )}
      </Modal>
    </section>
  );
}
