"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { adminApi } from "@/components/shell/backend";
import {
  ConfirmDialog,
  ListState,
  Notice,
  PageHeader,
  Pagination,
  StatusBadge,
  StatusTabs,
  VERIFICATION_STATUSES,
  VERIFICATION_TRANSITIONS,
  cx,
  errorMessage,
  formatDate,
  shortId,
  useAdminList,
} from "@/components/admin/ui";
import styles from "@/components/admin/admin.module.css";

type Provider = {
  providerProfileId: string;
  providerType?: string;
  businessName?: string;
  bio?: string;
  verificationStatus: string;
  ratingAvg?: number;
  ratingCount?: number;
  completedOrderCount?: number;
  isAcceptingOrders?: boolean;
  joinedAt?: string;
  userId?: string;
};

export default function AdminProvidersPage() {
  return <Suspense fallback={null}><ProvidersContent /></Suspense>;
}

function ProvidersContent() {
  const uiCopy = useUiCopy('ui');
const ACTION: Record<string, { label: string; className: string; confirm: string }> = {
  VERIFIED: {
    label: uiCopy('c272ec77cad'),
    className: styles.btnSuccess,
    confirm: uiCopy('c818dac4a3a'),
  },
  REJECTED: {
    label: uiCopy('cb61a0ebc42'),
    className: styles.btnDanger,
    confirm: uiCopy('c74bc0058b8'),
  },
  SUSPENDED: {
    label: uiCopy('cd339cc18e0'),
    className: styles.btnDanger,
    confirm: uiCopy('cfd313443f6'),
  },
};

const TYPE_LABEL: Record<string, string> = { INDIVIDUAL: uiCopy('c983dccf124'), COMPANY: uiCopy('cd4a964cc94') };



  const t = useTranslations("adminOperations");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedStatus = searchParams.get("status");
  const status = requestedStatus && VERIFICATION_STATUSES.includes(requestedStatus) ? requestedStatus : "PENDING";
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const setStatus = (next: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("status", next);
    router.replace(`${pathname}?${params.toString()}`);
  };
  const list = useAdminList<Provider>((page) => adminApi.listProviders({ status, page, size: 10, query }), `${status}:${query}`);
  const [pending, setPending] = useState<{ provider: Provider; next: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await adminApi.setProviderStatus(pending.provider.providerProfileId, pending.next);
      setNotice({
        tone: "success",
        text: uiCopy('cfb7e979962', { p0: (pending.provider.businessName ?? "provider"), p1: (t("status"+pending.next)) }),
      });
      list.reload();
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, t) });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <>
      <PageHeader title={uiCopy('c2d1effdf5f')} sub={uiCopy('c539d63df01')}>
        <button type="button" className={styles.btn} onClick={list.reload}>
          <RefreshCw size={14} /> {" "}{uiCopy('c46140fa817')}</button>
      </PageHeader>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <StatusTabs value={status} options={VERIFICATION_STATUSES} onChange={setStatus} />
      <form onSubmit={event => { event.preventDefault(); setQuery(searchText.trim()); }} className={styles.actions} style={{ marginBottom: 12 }}>
        <input aria-label={t("searchProviders")} placeholder={t("searchProviders")} value={searchText} onChange={event => setSearchText(event.target.value)} />
        <button type="submit" className={styles.btn}>{t("search")}</button>
      </form>

      <div className={styles.card}>
        <ListState loading={list.loading} error={list.error} empty={!list.items.length} onRetry={list.reload} />
        {!list.loading && !list.error && list.items.length > 0 && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>{uiCopy('c3bfbf92340')}</th>
                    <th>{uiCopy('c5592bc3c9a')}</th>
                    <th>{uiCopy('cb1bedfb576')}</th>
                    <th>{uiCopy('ccb31de8160')}</th>
                    <th>{uiCopy('cfc29e7e6df')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.items.map((p) => (
                    <tr key={p.providerProfileId}>
                      <td>
                        <div className={styles.cellMain}>{p.businessName || uiCopy('c78f1901403')}</div>
                        {p.bio && <div className={styles.cellSub}>{p.bio.length > 90 ? `${p.bio.slice(0, 90)}…` : p.bio}</div>}
                        <div className={styles.cellSub}>
                          {uiCopy('c5ddf75c050')}{" "}
                          <span className={styles.mono} title={p.userId}>
                            {shortId(p.userId)}
                          </span>
                        </div>
                      </td>
                      <td>{TYPE_LABEL[p.providerType ?? ""] ?? p.providerType ?? "—"}</td>
                      <td>
                        {p.ratingCount ? `${(p.ratingAvg ?? 0).toFixed(1)} ★ (${p.ratingCount})` : "—"}
                        <div className={styles.cellSub}>{p.completedOrderCount ?? 0} {" "}{uiCopy('c8f251a3335')}</div>
                      </td>
                      <td>{formatDate(p.joinedAt)}</td>
                      <td>
                        <StatusBadge status={p.verificationStatus} />
                      </td>
                      <td>
                        <div className={styles.actions}>
                          {(VERIFICATION_TRANSITIONS[p.verificationStatus] ?? []).map((next) => (
                            <button
                              key={next}
                              type="button"
                              className={cx(styles.btn, ACTION[next].className)}
                              onClick={() => setPending({ provider: p, next })}
                            >
                              {ACTION[next].label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={list.page}
              totalPages={list.totalPages}
              totalElements={list.totalElements}
              onChange={list.setPage}
            />
          </>
        )}
      </div>

      {pending && (
        <ConfirmDialog
          title={`${ACTION[pending.next].label} "${pending.provider.businessName ?? "provider"}"?`}
          body={ACTION[pending.next].confirm}
          confirmLabel={ACTION[pending.next].label}
          danger={pending.next !== "VERIFIED"}
          busy={busy}
          onConfirm={confirm}
          onCancel={() => setPending(null)}
        />
      )}
    </>
  );
}
