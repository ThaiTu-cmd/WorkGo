import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { TOP_UP_MINIMUM_VND } from "@/marketplace/api/paymentApi";
import type { Wallet } from "./model";
import styles from "./Finance.module.css";

export function PayDebt({ amount }: { amount: number }) {
  const t = useTranslations("finance");
  const locale = useLocale();
  return (
    <Link className={styles.link} href={localizedPagePath(locale, "finance", {
      tab: "deposit", amount: Math.max(TOP_UP_MINIMUM_VND, amount),
    })}>{t("repay")}</Link>
  );
}

type AmountProps = {
  payout?: boolean;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  error?: string;
};

export function AmountField({ payout, value, onChange, disabled, error }: AmountProps) {
  const t = useTranslations("finance");
  const locale = useLocale();
  const presets = payout ? [100_000, 500_000, 1_000_000] : [100_000, 200_000, 500_000, 1_000_000];
  return (
    <div className={styles.amount}>
      <Input name="amount" inputMode="numeric" autoComplete="off" label={t(payout ? "payoutInput" : "depositInput")}
        value={value} disabled={disabled} error={error}
        onChange={event => {
          const raw = event.target.value;
          if (/^\d*$/.test(raw)) onChange(raw);
        }} />
      <div className={styles.actions}>
        {presets.map(preset => (
          <Button size="sm" key={preset} variant="secondary" disabled={disabled}
            aria-pressed={Number(value) === preset} onClick={() => onChange(String(preset))}>
            {formatVnd(preset, locale)}
          </Button>
        ))}
      </div>
      <p className={styles.note}>{t(payout ? "payoutHint" : "depositHint")}</p>
    </div>
  );
}

export function Summary({ payout, wallet, value }: { payout?: boolean; wallet: Wallet; value: string }) {
  const t = useTranslations("finance");
  const locale = useLocale();
  return (
    <Card className={styles.stack}>
      <h2 className={styles.heading}>{t("summary")}</h2>
      <dl className={styles.details}>
        <div><dt>{t("available")}</dt><dd>{formatVnd(wallet.balance, locale)}</dd></div>
        <div><dt>{t("debt")}</dt><dd>{formatVnd(wallet.outstandingFee, locale)}</dd></div>
        <div className={styles.total}>
          <dt>{t(payout ? "payoutAmount" : "depositAmount")}</dt>
          <dd>{Number.isSafeInteger(Number(value)) ? formatVnd(value, locale) : "—"}</dd>
        </div>
      </dl>
    </Card>
  );
}
