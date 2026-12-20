"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import clsx from "clsx";
import { ArrowLeft, CalendarClock, Lock, Plus, Store, Unlock } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { localizedPagePath } from "@/lib/routes";
import { useSession } from "@/lib/session";
import { catalogErrorMessage, isNotProvider } from "@/marketplace/api/catalogApi";
import ConfirmModal from "@/features/orders/ConfirmModal";
import {
  SLOT_DURATIONS,
  WEEK_DAYS,
  emptyRule,
  toMinutes,
  useBlockSlot,
  useDeleteRule,
  useOnsiteServices,
  useRules,
  useSaveRule,
  useSlots,
  type Rule,
  type Slot,
  type SlotStatus,
} from "./api";
import styles from "./AvailabilityPage.module.css";

const TZ = "Asia/Ho_Chi_Minh";
const SLOT_TONE: Record<SlotStatus, BadgeTone> = { AVAILABLE: "success", HELD: "warning", BOOKED: "info", BLOCKED: "neutral" };
const TABS = ["hours", "slots"] as const;
type Tab = (typeof TABS)[number];

/** /provider/availability: gio lam viec theo tuan va cac khung gio dat lich cua dich vu ONSITE. */
export default function AvailabilityPage() {
  return (
    <RequireAuth>
      <AvailabilityView />
    </RequireAuth>
  );
}

function AvailabilityView() {
  const t = useTranslations("availability");
  const locale = useLocale();
  const session = useSession();
  const services = useOnsiteServices(session.ready);
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("hours");

  const onsite = services.data?.onsite ?? [];
  const serviceId = picked && onsite.some((s) => s.serviceId === picked) ? picked : (onsite[0]?.serviceId ?? null);
  const backHref = localizedPagePath(locale, "my-services");

  let body;
  if (services.isPending) {
    body = <Skeleton height={320} />;
  } else if (services.isError) {
    body = isNotProvider(services.error) ? (
      <EmptyState
        icon={<Store size={28} strokeWidth={1.75} />}
        title={t("notProviderTitle")}
        description={t("notProviderText")}
        action={<Button asChild><Link href={localizedPagePath(locale, "provider-onboarding")}>{t("becomeProvider")}</Link></Button>}
      />
    ) : (
      <ApiErrorState error={services.error} onRetry={() => services.refetch()} retrying={services.isFetching} />
    );
  } else if (!serviceId) {
    body = (
      <EmptyState
        icon={<CalendarClock size={28} strokeWidth={1.75} />}
        title={t("noOnsiteTitle")}
        description={services.data && services.data.total > 0 ? t("noOnsiteText") : t("noServicesText")}
        action={<Button asChild><Link href={localizedPagePath(locale, "service-form")}><Plus size={16} aria-hidden="true" />{t("createService")}</Link></Button>}
      />
    );
  } else {
    body = (
      <>
        <Select
          className={styles.picker}
          label={t("service")}
          value={serviceId}
          onChange={(e) => setPicked(e.target.value)}
          options={onsite.map((s) => ({ value: s.serviceId, label: s.title || t("untitled") }))}
        />
        <Tabs
          ariaLabel={t("sections")}
          value={tab}
          onValueChange={(v) => setTab(v as Tab)}
          items={TABS.map((k) => ({ value: k, label: t(`tab.${k}`) }))}
        />
        {tab === "hours" ? <HoursSection key={serviceId} serviceId={serviceId} /> : <SlotsSection key={serviceId} serviceId={serviceId} />}
      </>
    );
  }

  return (
    <div className={clsx("wg-container", styles.page)}>
      <Link href={backHref} className={styles.back}><ArrowLeft size={16} aria-hidden="true" />{t("back")}</Link>
      <header className={styles.head}>
        <h1 className={styles.title}>{t("title")}</h1>
        <p className={styles.subtitle}>{t("subtitle")}</p>
      </header>
      {body}
    </div>
  );
}

// ===== Gio lam viec theo tuan =====

function HoursSection({ serviceId }: { serviceId: string }) {
  const t = useTranslations("availability");
  const locale = useLocale();
  const toast = useToast();
  const rules = useRules(serviceId);
  const save = useSaveRule(serviceId);
  const remove = useDeleteRule(serviceId);
  const [editing, setEditing] = useState<Rule | null>(null);
  const [deleting, setDeleting] = useState<Rule | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<number, Rule[]>();
    for (const r of rules.data ?? []) map.set(r.dayOfWeek, [...(map.get(r.dayOfWeek) ?? []), r]);
    for (const list of map.values()) list.sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    return map;
  }, [rules.data]);

  const activeHours = useMemo(
    () => (rules.data ?? []).filter((r) => r.status === "ACTIVE").reduce((sum, r) => sum + (toMinutes(r.end) - toMinutes(r.start)) / 60, 0),
    [rules.data],
  );

  if (rules.isPending) return <Skeleton height={360} />;
  if (rules.isError) return <ApiErrorState error={rules.error} onRetry={() => rules.refetch()} retrying={rules.isFetching} />;

  const dayName = (d: number) => t(`day.${d}`);
  const fmtHours = (n: number) => new Intl.NumberFormat(locale === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 1 }).format(n);

  const onSave = (rule: Rule) =>
    save.mutate(rule, {
      onSuccess: () => {
        setEditing(null);
        toast.show({ tone: "success", message: t(rule.id ? "saved" : "added") });
      },
    });

  const onDelete = () => {
    if (!deleting?.id) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        setDeleting(null);
        setEditing(null);
        toast.show({ tone: "success", message: t("deleted") });
      },
    });
  };

  return (
    <section className={styles.section}>
      <div className={styles.summary}>
        <span><strong>{rules.data.length}</strong> {t("rulesCount", { count: rules.data.length })}</span>
        <span><strong>{fmtHours(activeHours)}</strong> {t("hoursPerWeek")}</span>
        <Button size="sm" onClick={() => { save.reset(); setEditing(emptyRule()); }}><Plus size={14} aria-hidden="true" />{t("addHours")}</Button>
      </div>

      <Card padding="none">
        <ul className={styles.days}>
          {WEEK_DAYS.map((d) => {
            const list = byDay.get(d) ?? [];
            return (
              <li key={d} className={styles.day}>
                <div className={styles.dayName}>{dayName(d)}</div>
                <div className={styles.dayRules}>
                  {list.length === 0 && <span className={styles.closed}>{t("closed")}</span>}
                  {list.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={clsx(styles.ruleChip, r.status !== "ACTIVE" && styles.ruleOff)}
                      onClick={() => { save.reset(); setEditing(r); }}
                      aria-label={t("editRule", { p0: dayName(d), p1: r.start, p2: r.end })}
                    >
                      <span className={styles.ruleTime}>{r.start} – {r.end}</span>
                      <span className={styles.ruleMeta}>
                        {t("slotMinutes", { p0: r.slotDurationMinute })}
                        {r.status !== "ACTIVE" && <> · {t("paused")}</>}
                      </span>
                    </button>
                  ))}
                </div>
                <Button variant="ghost" size="sm" onClick={() => { save.reset(); setEditing(emptyRule(d)); }} aria-label={t("addFor", { p0: dayName(d) })}>
                  <Plus size={14} aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>
      <p className={styles.note}>{t("zoneNote")}</p>

      {editing && !deleting && (
        <RuleModal
          rule={editing}
          rules={rules.data}
          saving={save.isPending}
          error={save.isError ? catalogErrorMessage(save.error) : undefined}
          onClose={() => setEditing(null)}
          onSave={onSave}
          onDelete={() => setDeleting(editing)}
        />
      )}

      <ConfirmModal
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={t("deleteTitle")}
        description={deleting ? t("deleteText", { p0: dayName(deleting.dayOfWeek), p1: deleting.start, p2: deleting.end }) : undefined}
        confirmLabel={t("delete")}
        variant="danger"
        busy={remove.isPending}
        error={remove.isError ? catalogErrorMessage(remove.error) : undefined}
        onConfirm={onDelete}
      />
    </section>
  );
}

function RuleModal({ rule, rules, saving, error, onClose, onSave, onDelete }: {
  rule: Rule;
  rules: Rule[];
  saving: boolean;
  error?: string;
  onClose: () => void;
  onSave: (rule: Rule) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("availability");
  const [draft, setDraft] = useState<Rule>(rule);
  const [problem, setProblem] = useState<string | null>(null);
  const set = <K extends keyof Rule>(key: K, value: Rule[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const validate = () => {
    const s = toMinutes(draft.start);
    const e = toMinutes(draft.end);
    if (!draft.start || !draft.end || e <= s) return t("errOrder");
    if (e - s < draft.slotDurationMinute) return t("errDuration");
    const clash = rules.find((r) => r.id !== draft.id && r.dayOfWeek === draft.dayOfWeek && s < toMinutes(r.end) && e > toMinutes(r.start));
    return clash ? t("errOverlap", { p0: clash.start, p1: clash.end }) : null;
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const msg = validate();
    setProblem(msg);
    if (!msg) onSave(draft);
  };

  return (
    <Modal
      open
      onOpenChange={(v) => !v && !saving && onClose()}
      title={t(draft.id ? "editTitle" : "addTitle")}
      dismissible={!saving}
      size="md"
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        <Select
          label={t("dayLabel")}
          value={String(draft.dayOfWeek)}
          onChange={(e) => set("dayOfWeek", Number(e.target.value))}
          options={WEEK_DAYS.map((d) => ({ value: String(d), label: t(`day.${d}`) }))}
        />
        <div className={styles.formRow}>
          <Input type="time" step={900} label={t("from")} value={draft.start} onChange={(e) => set("start", e.target.value)} required />
          <Input type="time" step={900} label={t("to")} value={draft.end} onChange={(e) => set("end", e.target.value)} required />
        </div>
        <Select
          label={t("slotLength")}
          hint={t("slotHint")}
          value={String(draft.slotDurationMinute)}
          onChange={(e) => set("slotDurationMinute", Number(e.target.value))}
          options={SLOT_DURATIONS.map((m) => ({ value: String(m), label: t("slotMinutes", { p0: m }) }))}
        />
        <label className={styles.toggle}>
          <input type="checkbox" checked={draft.status === "ACTIVE"} onChange={(e) => set("status", e.target.checked ? "ACTIVE" : "INACTIVE")} />
          <span>{t("acceptBookings")}</span>
        </label>
        {(problem || error) && <p className={styles.formError} role="alert">{problem ?? error}</p>}
        <div className={styles.formActions}>
          {draft.id && <Button type="button" variant="danger" disabled={saving} onClick={onDelete}>{t("delete")}</Button>}
          <span className={styles.spacer} />
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>{t("cancel")}</Button>
          <Button type="submit" loading={saving}>{t(draft.id ? "save" : "add")}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ===== Khung gio sap toi =====

const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

function SlotsSection({ serviceId }: { serviceId: string }) {
  const t = useTranslations("availability");
  const locale = useLocale();
  const toast = useToast();
  const slots = useSlots(serviceId);
  const block = useBlockSlot(serviceId);
  const intl = locale === "en" ? "en-US" : "vi-VN";

  const groups = useMemo(() => {
    const sorted = [...(slots.data ?? [])].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
    const map = new Map<string, Slot[]>();
    for (const s of sorted) map.set(dayKey(s.startedAt), [...(map.get(dayKey(s.startedAt)) ?? []), s]);
    return [...map.entries()];
  }, [slots.data]);

  if (slots.isPending) return <Skeleton height={280} />;
  if (slots.isError) return <ApiErrorState error={slots.error} onRetry={() => slots.refetch()} retrying={slots.isFetching} />;
  if (groups.length === 0) {
    return <EmptyState icon={<CalendarClock size={28} strokeWidth={1.75} />} title={t("noSlotsTitle")} description={t("noSlotsText")} />;
  }

  const time = (iso: string) => new Intl.DateTimeFormat(intl, { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
  const dayLabel = (iso: string) => new Intl.DateTimeFormat(intl, { weekday: "long", day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso));

  const toggle = (slot: Slot) => {
    const blocked = slot.status !== "BLOCKED";
    block.mutate({ slot, blocked }, {
      onSuccess: () => toast.show({ tone: "success", message: t(blocked ? "slotBlocked" : "slotOpened") }),
      onError: (err) => toast.show({ tone: "danger", message: catalogErrorMessage(err) }),
    });
  };

  return (
    <section className={styles.section}>
      <p className={styles.note}>{t("slotsNote")}</p>
      {groups.map(([key, items]) => (
        <Card key={key} padding="none">
          <h2 className={styles.slotDay}>{dayLabel(items[0].startedAt)}</h2>
          <ul className={styles.slotList}>
            {items.map((s) => {
              const canToggle = s.status === "AVAILABLE" || s.status === "BLOCKED";
              const busy = block.isPending && block.variables?.slot.bookingSlotId === s.bookingSlotId;
              return (
                <li key={s.bookingSlotId} className={styles.slotRow}>
                  <span className={styles.slotTime}>{time(s.startedAt)} – {time(s.endAt)}</span>
                  <Badge tone={SLOT_TONE[s.status]} size="sm" dot>{t(`slotStatus.${s.status}`)}</Badge>
                  <span className={styles.spacer} />
                  {canToggle && (
                    <Button variant="ghost" size="sm" loading={busy} disabled={block.isPending} onClick={() => toggle(s)}>
                      {s.status === "BLOCKED" ? <Unlock size={14} aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />}
                      {t(s.status === "BLOCKED" ? "unblock" : "block")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </section>
  );
}
