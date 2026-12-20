"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { Tabs } from "@/components/ui/Tabs";
import RequireAuth from "@/components/layout/RequireAuth";
import { useSession } from "@/lib/session";
import { accountOf } from "./api";
import CasesTab from "./CasesTab";
import ReputationTab from "./ReputationTab";
import SanctionsTab from "./SanctionsTab";
import styles from "./Disputes.module.css";

const TABS = ["cases", "reputation", "sanctions"] as const;
type Tab = (typeof TABS)[number];

/** /disputes: trung tam giai quyet — su co & bao cao (moi nguoi), uy tin va che tai (nguoi ban). */
export default function DisputesPage({ orderId, initialTab }: { orderId?: string; initialTab?: string }) {
  return (
    <RequireAuth>
      <SessionKeyed orderId={orderId} initialTab={initialTab} />
    </RequireAuth>
  );
}

// Doi tai khoan thi dung lai trang tu dau (tab, bo loc) cho dung vai moi.
function SessionKeyed(props: { orderId?: string; initialTab?: string }) {
  const { token } = useSession();
  const { userId, providerId } = accountOf(token);
  return <DisputesView key={userId ?? "guest"} providerId={providerId} {...props} />;
}

function DisputesView({ orderId, initialTab, providerId }: { orderId?: string; initialTab?: string; providerId: string | null }) {
  const t = useTranslations("disputes");
  const allowed: Tab[] = providerId ? [...TABS] : ["cases"];
  const [tab, setTab] = useState<Tab>(allowed.includes(initialTab as Tab) ? (initialTab as Tab) : "cases");

  const changeTab = (v: string) => {
    setTab(v as Tab);
    // Giu tab tren URL de F5 / chia se link mo dung tab, khong them muc lich su.
    const url = new URL(window.location.href);
    if (v === "cases") url.searchParams.delete("tab");
    else url.searchParams.set("tab", v);
    window.history.replaceState(window.history.state, "", url);
  };

  return (
    <div className={clsx("wg-container", styles.page)}>
      <header>
        <h1 className={styles.title}>{t("title")}</h1>
        <p className={styles.subtitle}>{t(providerId ? "subtitleSeller" : "subtitle")}</p>
      </header>
      {providerId ? (
        <Tabs
          ariaLabel={t("sections")}
          value={tab}
          onValueChange={changeTab}
          items={allowed.map((v) => ({ value: v, label: t(`tabs.${v}`) }))}
          panels={{
            cases: <CasesTab orderId={orderId} providerId={providerId} />,
            reputation: <ReputationTab providerId={providerId} />,
            sanctions: <SanctionsTab providerId={providerId} />,
          }}
        />
      ) : (
        <CasesTab orderId={orderId} providerId={providerId} />
      )}
    </div>
  );
}
