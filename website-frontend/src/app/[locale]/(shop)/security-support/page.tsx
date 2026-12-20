"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ArrowLeft, CheckCircle2, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, Input, Textarea } from "@/components/ui";
import styles from "@/features/help/HelpPage.module.css";

export default function SecuritySupportPage() {
  const locale = useLocale();
  const uiCopy = useTranslations("ui");
  const t = useTranslations("help");

  const [contact, setContact] = useState("");
  const [description, setDescription] = useState("");
  const [receipt, setReceipt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/v1/identity/support/security-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact, description }),
        credentials: "omit",
      });
      const body = await r.json();
      if (!r.ok || !body?.result?.id) {
        throw new Error(body?.message ?? uiCopy("cb930552191"));
      }
      setReceipt(body.result.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };

  return (
    <div className={clsx("wg-container", styles.narrow)}>
      <Card padding="lg">
        <div className={styles.statusCard}>
          <div>
            <Badge tone="neutral">{t("securityBadge")}</Badge>
          </div>
          <div className={styles.statusIcon} aria-hidden="true">
            {receipt ? <CheckCircle2 size={24} /> : <ShieldAlert size={24} />}
          </div>
          <h1 className={styles.title}>{uiCopy("c39bf31678f")}</h1>
          <p className={styles.subtitle}>{uiCopy("c2032c2b1b9")}</p>

          {receipt ? (
            <div className={styles.alert} role="status">
              {uiCopy("c1421af7d56")}{" "}
              <code className={styles.receiptCode}>{receipt}</code>
              {uiCopy("c87e710208f")}
            </div>
          ) : (
            <form onSubmit={onSubmit} className={styles.form}>
              <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: "var(--space-4)" }}>
                <Input
                  id="sec-contact"
                  type="email"
                  label={uiCopy("cbf07c24929")}
                  required
                  maxLength={254}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                />

                <Textarea
                  id="sec-description"
                  rows={5}
                  label={uiCopy("cd72886ed66")}
                  required
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />

                <p className={styles.hint}>{uiCopy("cb0ffd09457")}</p>

                <div>
                  <Button type="submit" variant="dark" loading={busy}>
                    {uiCopy("ce573dc5070")}
                  </Button>
                </div>
              </fieldset>
            </form>
          )}

          {error && (
            <div className={clsx(styles.alert, styles.alertDanger)} role="alert">
              {error}
            </div>
          )}

          <div>
            <Link href={`/${locale}/login`} className={clsx(styles.linkButton, styles.linkSecondary)}>
              <ArrowLeft size={16} aria-hidden="true" />
              {t("backToLogin")}
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
