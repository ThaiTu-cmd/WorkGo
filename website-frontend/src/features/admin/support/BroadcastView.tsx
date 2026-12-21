"use client";

import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { apiErrorMessage } from "@/lib/api/errors";
import adminApi from "@/marketplace/api/adminApi";
import { useAdmin } from "../AdminShell";
import { groupLabelKeyForSection, sectionLabelKey } from "../adminPolicy";
import { shortCode } from "../adminFilter";
import { recipientQuery, toggleRecipient } from "../adminData";
import { AdminPagination } from "../components/AdminPagination";
import { formatAdminTimestamp } from "../components/AdminDateCell";
import { AdminDetailPair } from "../components/AdminDetailPair";
import { AdminModal } from "../components/AdminModal";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { AdminStatusBadge } from "../components/AdminStatusBadge";
import { SlideConfirm } from "../components/SlideConfirm";
import shared from "../components/AdminShared.module.css";

type UserOption = {
  userId: string;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
};

type BroadcastJobRow = {
  id: string;
  audience: string;
  title: string;
  body: string;
  totalRecipients: number;
  createdCount: number;
  replayedCount: number;
  failedCount: number;
  status: string;
  createdAt: string;
};

type Props = {
  embedded?: boolean;
};

function displayUserName(user: UserOption): string {
  return [user.lastName, user.firstName].filter(Boolean).join(" ").trim() || user.userName;
}

export default function BroadcastView({ embedded = false }: Props) {
  const t = useTranslations("admin");
  const tErr = useTranslations("apiErrors");
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { role, sessionKey } = useAdmin();

  const [audience, setAudience] = useState<"SELECTED" | "ALL">("SELECTED");
  const [recipientSearch, setRecipientSearch] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<UserOption[]>([]);
  const [recipientPage, setRecipientPage] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sendIntentKey, setSendIntentKey] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ["admin", sessionKey, "broadcast-users", recipientSearch.trim(), recipientPage],
    enabled: audience === "SELECTED",
    queryFn: async () => (await adminApi.listUsers({
      page: recipientPage, size: 20, query: recipientQuery(recipientSearch), status: "ACTIVE",
    }))?.result as { data: UserOption[]; totalElements: number; totalPages: number },
  });

  const statsQuery = useQuery({
    queryKey: ["admin", sessionKey, "broadcast-identity-stats"],
    queryFn: async () => (await adminApi.getStats("identity"))?.result as Record<string, number> | undefined,
  });

  const jobsQuery = useQuery({
    queryKey: ["admin", sessionKey, "broadcast-jobs"],
    queryFn: async () => ((await adminApi.listBroadcastJobs())?.result ?? []) as BroadcastJobRow[],
  });

  const filteredUsers = usersQuery.data?.data ?? [];
  const jobs = jobsQuery.data ?? [];
  const totalActiveUsers = Number(statsQuery.data?.activeUsers ?? 0);
  const effectiveRecipients = audience === "ALL" ? [] : selectedUsers.map(user => user.userId);
  const recipientCount = audience === "ALL" ? totalActiveUsers : selectedUsers.length;

  const sendMutation = useMutation({
    mutationFn: () => {
      const key = sendIntentKey || crypto.randomUUID();
      if (!sendIntentKey) setSendIntentKey(key);
      return adminApi.createBroadcastJob(
        {
          audience,
          recipientIds: effectiveRecipients,
          title: title.trim(),
          body: body.trim(),
        },
        key,
      );
    },
    onSuccess: async (res) => {
      const job = (res as { result?: BroadcastJobRow } | null)?.result;
      await queryClient.invalidateQueries({ queryKey: ["admin", sessionKey, "broadcast-jobs"] });
      setSliderOpen(false);
      if (job && job.status !== "COMPLETE") {
        setActionError(`${job.status} (${job.createdCount + job.replayedCount}/${job.totalRecipients}, failed: ${job.failedCount})`);
        return;
      }
      toast.show({ tone: "success", message: t("support.broadcastSent") });
      setTitle("");
      setBody("");
      setSelectedUsers([]);
      setSendIntentKey(null);
      setActionError(null);
      setConfirmOpen(false);
    },
    onError: (error) => setActionError(apiErrorMessage(error, (key) => tErr(key))),
  });

  const toggleUser = (user: UserOption) => {
    setSendIntentKey(null);
    setSelectedUsers(prev => toggleRecipient(prev, user));
  };

  const canSend = recipientCount <= 100 &&
    title.trim().length > 0 &&
    body.trim().length > 0 &&
    (audience === "ALL" ? recipientCount > 0 : effectiveRecipients.length > 0);

  const audienceSummary =
    (audience === "ALL" ? t("support.allRecipientsPrefix") : "") +
    t("support.recipientCount", { count: recipientCount });

  const handleReviewSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSend) return;
    setActionError(null);
    setSendIntentKey((prev) => prev || crypto.randomUUID());
    setConfirmOpen(true);
  };

  return (
    <>
      {!embedded && (
        <AdminPageHeader
          breadcrumb={`${t(groupLabelKeyForSection(role, "broadcast"))} / ${t(sectionLabelKey(role, "broadcast"))}`}
          title={t(sectionLabelKey(role, "broadcast"))}
        />
      )}

      <div className={shared.modalGrid}>
        <form
          className={shared.card}
          style={{ padding: 24 }}
          onSubmit={handleReviewSubmit}
          noValidate
        >
          <div className={shared.stack}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: "-0.025em" }}>
              {t("support.broadcastTitle")}
            </h2>

            <fieldset style={{ border: 0, padding: 0, margin: 0 }} className={shared.stack}>
              <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                {t("support.audience")}
              </legend>

              <label className={shared.radioRow}>
                <input
                  type="radio"
                  name="bc-audience"
                  checked={audience === "SELECTED"}
                  onChange={() => {
                    setAudience("SELECTED");
                    setSendIntentKey(null);
                  }}
                />
                <span>{t("support.selected")}</span>
              </label>

              <label className={shared.radioRow}>
                <input
                  type="radio"
                  name="bc-audience"
                  checked={audience === "ALL"}
                  onChange={() => {
                    setAudience("ALL");
                    setSendIntentKey(null);
                  }}
                />
                <span>{t("support.all")}</span>
              </label>

              {audience === "SELECTED" && (
                <div className={shared.stack}>
                  <Input
                    type="search"
                    aria-label={t("support.searchRecipients")}
                    placeholder={t("support.searchRecipients")}
                    value={recipientSearch}
                    onChange={(event) => {
                      setRecipientSearch(event.target.value);
                      setRecipientPage(0);
                    }}
                  />
                  {usersQuery.isError ? (
                    <p className={shared.inlineError} role="alert">{apiErrorMessage(usersQuery.error, key => tErr(key))}</p>
                  ) : usersQuery.isPending ? <progress /> : filteredUsers.length === 0 ? (
                    <small style={{ color: "var(--ink-soft)" }}>{t("support.noRecipients")}</small>
                  ) : (
                    <div className={shared.scrollPeople}>
                      {filteredUsers.map((user) => (
                        <label key={user.userId} className={shared.personChoice}>
                          <input
                            type="checkbox"
                            checked={effectiveRecipients.includes(user.userId)}
                            onChange={() => toggleUser(user)}
                          />
                          <span>
                            <span>{displayUserName(user)}</span>
                            <small>{user.email || shortCode("US", user.userId)}</small>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  {usersQuery.data && <AdminPagination
                    page={recipientPage} pageSize={20} totalPages={usersQuery.data.totalPages}
                    totalElements={usersQuery.data.totalElements} onChange={setRecipientPage}
                  />}
                </div>
              )}
            </fieldset>

            <Input
              label={t("support.title")}
              required
              maxLength={160}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setSendIntentKey(null);
              }}
            />
            <Textarea
              label={t("support.body")}
              required
              rows={4}
              maxLength={1000}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                setSendIntentKey(null);
              }}
            />

            {recipientCount > 100 && <p role="alert">{t("support.broadcastLimit")}</p>}
            <Button type="submit" variant="dark" disabled={!canSend} style={{ alignSelf: "flex-start" }}>
              {t("support.reviewAndSend")}
            </Button>
          </div>
        </form>

        <div className={shared.stack}>
          <section className={shared.card} style={{ padding: 24 }}>
            <div className={shared.stack}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: "-0.025em" }}>
                {t("support.preview")}
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: "var(--ink-soft)" }}>{audienceSummary}</p>
              <div className={shared.notice}>
                <Bell size={20} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <div>
                  <strong>{title.trim() || "WorkGo"}</strong>
                  {body.trim() && <p>{body.trim()}</p>}
                </div>
              </div>
            </div>
          </section>

          <section className={shared.card} style={{ padding: 24 }}>
            <div className={shared.stack}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: "-0.025em" }}>
                {t("support.broadcastHistory")}
              </h2>
              {jobsQuery.isError ? (
                <p className={shared.inlineError} role="alert">
                  {apiErrorMessage(jobsQuery.error, (key) => tErr(key))}
                </p>
              ) : jobsQuery.isPending ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--ink-soft)" }}>…</p>
              ) : jobs.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--ink-soft)" }}>{t("support.broadcastEmpty")}</p>
              ) : (
                jobs.map((job) => (
                  <details key={job.id} className={shared.detailsBox}>
                    <summary>
                      {job.title} · {shortCode("BC", job.id)}
                    </summary>
                    <div className={shared.stack}>
                      <AdminStatusBadge status={job.status} />
                      <div className={shared.pairs}>
                        <AdminDetailPair
                          label={t("support.audience")}
                          value={t("support.recipientCount", { count: job.totalRecipients })}
                        />
                        <AdminDetailPair
                          label={t("users.time")}
                          value={formatAdminTimestamp(job.createdAt, locale)}
                        />
                      </div>
                      <p style={{ margin: 0, fontSize: 13, whiteSpace: "pre-wrap" }}>{job.body}</p>
                    </div>
                  </details>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      <AdminModal
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmOpen(false);
            setSliderOpen(false);
            setActionError(null);
          }
        }}
        dismissible={!sliderOpen && !sendMutation.isPending}
        title={t("support.sendConfirmTitle")}
        actions={
          <>
            <Button
              variant="secondary"
              disabled={sendMutation.isPending}
              onClick={() => setConfirmOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <SlideConfirm
              tone="positive"
              buttonVariant="dark"
              triggerLabel={t("common.confirm")}
              sliderLabel={t("common.slideConfirm")}
              disabled={!canSend}
              loading={sendMutation.isPending}
              onOpenChange={setSliderOpen}
              onConfirm={() => sendMutation.mutate()}
            />
          </>
        }
      >
        <div className={shared.stack}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title.trim()}</h3>
          <p style={{ margin: 0, fontSize: 13, whiteSpace: "pre-wrap" }}>{body.trim()}</p>
          <strong style={{ fontSize: 13 }}>{audienceSummary}</strong>
          {audience === "SELECTED" && (
            <ul className={shared.bulkList}>
              {selectedUsers.map((user) => (
                <li key={user.userId}>
                  {displayUserName(user)}
                  <small>{user.email || shortCode("US", user.userId)}</small>
                </li>
              ))}
            </ul>
          )}
          {actionError && <p className={shared.inlineError} role="alert">{actionError}</p>}
        </div>
      </AdminModal>
    </>
  );
}
