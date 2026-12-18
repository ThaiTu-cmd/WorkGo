"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, ExternalLink, FileText, RefreshCw } from "lucide-react";
import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { adminApi } from "@/components/shell/backend";
import {
  AdminModal,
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
  downloadAdminFile,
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

type Verification = {
  providerVerificationId: string;
  verificationType?: string;
  documentType?: string;
  verificationStatus: string;
  submittedAt?: string;
};

type VerificationDocument = { verificationDocumentId: string; originalName: string; mimeType: string };

type Account = { userName?: string; firstName?: string; lastName?: string; email?: string; phone?: string };

type DocPreview = { id: string; verificationId: string; name: string; mimeType: string; url: string | null; status?: string };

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
  const [detail, setDetail] = useState<Provider | null>(null);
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
      setDetail(null);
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
                          <button type="button" className={styles.btn} onClick={() => setDetail(p)}>{t("viewDetail")}</button>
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

      {/* Giữ modal chi tiết mount khi mở ConfirmDialog: bấm Hủy không phải tải lại giấy tờ. */}
      {detail && (
        <AdminModal title={t("providerDetail")} wide busy={Boolean(pending)} onClose={() => setDetail(null)}>
          <ProviderDetail provider={detail} typeLabel={TYPE_LABEL[detail.providerType ?? ""] ?? detail.providerType ?? "—"} />
          <div className={styles.dialogActions}>
            {(VERIFICATION_TRANSITIONS[detail.verificationStatus] ?? []).map((next) => (
              <button key={next} type="button" className={cx(styles.btn, ACTION[next].className)} onClick={() => setPending({ provider: detail, next })}>
                {ACTION[next].label}
              </button>
            ))}
          </div>
        </AdminModal>
      )}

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

// Panel chi tiết đơn duyệt (mục 2 góp ý lần 1): thông tin hồ sơ, tài khoản và giấy tờ KYC (ảnh hoặc PDF).
function ProviderDetail({ provider, typeLabel }: { provider: Provider; typeLabel: string }) {
  const t = useTranslations("adminOperations");
  const uiCopy = useUiCopy('ui');
  const [account, setAccount] = useState<Account | null>(null);
  const [accountError, setAccountError] = useState(false);
  const [docs, setDocs] = useState<DocPreview[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    if (provider.userId) {
      adminApi.getUser(provider.userId)
        .then((res: { result?: Account }) => { if (active) setAccount(res?.result ?? null); })
        .catch(() => { if (active) setAccountError(true); });
    }
    const loadPreview = async (verificationId: string, file: VerificationDocument) => {
      if (!file.mimeType?.startsWith("image/") && file.mimeType !== "application/pdf") return null;
      const blob = await adminApi.downloadVerificationDocument(verificationId, file.verificationDocumentId);
      if (!active || !(blob instanceof Blob)) return null;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return url;
    };
    (async () => {
      try {
        const res = await adminApi.listProviderVerifications(provider.providerProfileId, { size: 20 });
        const verifications: Verification[] = res?.result?.data ?? [];
        const docLists = await Promise.all(verifications.map(async (v) => {
          const docRes = await adminApi.listVerificationDocuments(v.providerVerificationId);
          const files: VerificationDocument[] = docRes?.result ?? [];
          return files.map((file) => ({ v, file }));
        }));
        if (!active) return;
        const entries = docLists.flat();
        const previews = await Promise.allSettled(entries.map(({ v, file }) => loadPreview(v.providerVerificationId, file)));
        if (!active) return;
        setDocs(entries.map(({ v, file }, i) => {
          const preview = previews[i];
          return {
            id: file.verificationDocumentId,
            verificationId: v.providerVerificationId,
            name: file.originalName,
            mimeType: file.mimeType,
            url: preview.status === "fulfilled" ? preview.value : null,
            status: v.verificationStatus,
          };
        }));
      } catch (err) {
        if (active) { setDocs([]); setError(errorMessage(err, t)); }
      }
    })();
    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [provider.providerProfileId, provider.userId, t]);

  const download = async (doc: DocPreview) => {
    setError(null);
    try {
      const blob = await adminApi.downloadVerificationDocument(doc.verificationId, doc.id);
      if (!(blob instanceof Blob)) throw new Error(t("downloadFailed"));
      downloadAdminFile(blob, doc.name);
    } catch {
      setError(t("downloadFailed"));
    }
  };

  const fullName = [account?.lastName, account?.firstName].filter(Boolean).join(" ");
  return (
    <div className={styles.stack}>
      {accountError && <Notice tone="error">{t("accountLoadFailed")}</Notice>}
      <dl className={styles.detailGrid}>
        <div><dt>{t("providerName")}</dt><dd><strong>{provider.businessName || "—"}</strong></dd></div>
        <div><dt>{t("status")}</dt><dd><StatusBadge status={provider.verificationStatus} /></dd></div>
        <div><dt>{uiCopy('c3bfbf92340')}</dt><dd>{typeLabel}</dd></div>
        <div><dt>{uiCopy('cb1bedfb576')}</dt><dd>{formatDate(provider.joinedAt)}</dd></div>
        <div><dt>{t("contact")}</dt><dd>{fullName || account?.userName || shortId(provider.userId)}{account?.userName ? <div className={styles.cellSub}>@{account.userName}</div> : null}</dd></div>
        <div><dt>{t("emailPhone")}</dt><dd>{account?.email || "—"}<div className={styles.cellSub}>{account?.phone || "—"}</div></dd></div>
        <div><dt>{t("acceptingOrders")}</dt><dd>{provider.isAcceptingOrders ? t("yes") : t("no")}</dd></div>
        <div><dt>{t("profileId")}</dt><dd className={styles.mono}>{provider.providerProfileId}</dd></div>
        <div className={styles.detailFull}><dt>{t("bio")}</dt><dd style={{ whiteSpace: "pre-wrap" }}>{provider.bio || "—"}</dd></div>
      </dl>

      <h3 className={styles.dialogTitle}>{t("kycDocuments")}</h3>
      <p className={styles.cellSub}>{t("kycStatusHint")}</p>
      {error && <Notice tone="error">{error}</Notice>}
      {docs === null ? <p className={styles.cellSub}>{t("loadingDetail")}</p>
        : docs.length === 0 ? <p className={styles.cellSub}>{t("noDocuments")}</p>
        : <div className={styles.docGrid}>
          {docs.map((doc) => (
            <figure key={doc.id} style={{ margin: 0 }}>
              {doc.url && doc.mimeType?.startsWith("image/")
                // eslint-disable-next-line @next/next/no-img-element
                ? <a href={doc.url} target="_blank" rel="noopener noreferrer" title={t("openFull")}><img src={doc.url} alt={doc.name} className={styles.docThumb} /></a>
                : doc.url
                  ? <a href={doc.url} target="_blank" rel="noopener noreferrer" title={t("openFile")} aria-label={`${t("openFile")}: ${doc.name}`} className={styles.docThumb} style={{ display: "grid", placeItems: "center" }}><FileText size={22} aria-hidden="true" /></a>
                  : <div className={styles.docThumb} style={{ display: "grid", placeItems: "center" }}><ExternalLink size={18} aria-hidden="true" /></div>}
              <figcaption className={styles.cellSub}>{doc.name}{doc.status ? ` · ${doc.status}` : ""}</figcaption>
              <button type="button" className={styles.btn} onClick={() => void download(doc)}>
                <Download size={14} aria-hidden="true" /> {t("download")}
              </button>
            </figure>
          ))}
        </div>}
    </div>
  );
}
