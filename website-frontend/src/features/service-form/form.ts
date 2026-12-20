"use client";

import { catalogApi } from "@/marketplace/api/catalogApi";
import { pageItems, toPackages } from "@/marketplace/api/adapters";
import * as sync from "@/marketplace/pages/ServiceForm/serviceFormSync";
import { isHttpUrl, sanitizeText, validateAddons, validateDescription, validatePrice, validateTitle } from "@/marketplace/pages/ServiceForm/formValidation";

// Trang thai form tao/sua dich vu + tai du lieu khi sua + luu tung buoc len catalog-service.

export type Execution = "DIGITAL" | "ONSITE";
export type MediaItem = { id?: string; url?: string; stored?: boolean; file?: File };
export type AddonRow = { key: string; id?: string; name: string; desc: string; price: number | "" };
export type FaqRow = { key: string; question: string; answer: string };

export type ServiceForm = {
  title: string;
  categoryId: string;
  executionType: Execution;
  description: string;
  price: number | "";
  days: number;
  minutes: number;
  revisions: string;
  addons: AddonRow[];
  faqs: FaqRow[];
  cover: MediaItem | null;
  gallery: MediaItem[];
  video: MediaItem | null;
};

type ServerMedia = { cover: MediaItem | null; gallery: MediaItem[]; video: MediaItem | null };

/** Nhung gi server dang giu: lan luu sau chi tao/sua/xoa phan con thieu (ke ca khi lan truoc loi giua chung). */
export type ServerState = {
  serviceId: string | null;
  status: string;
  packageId: string | null;
  packageName: string;
  addonIds: string[];
  media: ServerMedia | null;
  pendingMediaDelete: string | null;
  faqsSaved: boolean;
};

export const STEPS = ["overview", "pricing", "description", "gallery", "publish"] as const;
export type Step = (typeof STEPS)[number];

export const DAY_OPTIONS = [1, 2, 3, 5, 7, 10, 14, 21, 30];
export const MINUTE_OPTIONS = [30, 60, 90, 120, 180, 240, 360, 480];
export const MAX_FAQS = 20;
export const MAX_GALLERY = 8;

let seq = 0;
export const newKey = () => `k${++seq}`;

export const emptyForm = (): ServiceForm => ({
  title: "",
  categoryId: "",
  executionType: "DIGITAL",
  description: "",
  price: "",
  days: 3,
  minutes: 60,
  revisions: "2",
  addons: [],
  faqs: [],
  cover: null,
  gallery: [],
  video: null,
});

export const emptyServer = (): ServerState => ({
  serviceId: null,
  status: "DRAFT",
  packageId: null,
  packageName: "",
  addonIds: [],
  media: null,
  pendingMediaDelete: null,
  faqsSaved: false,
});

// Ham JS cu (serviceFormSync) suy kieu qua hep, goi qua kieu long cho TS.
type MediaStep = { op: "upload" | "create" | "update" | "delete"; id?: string; file?: File; replaceId?: string; body: { url?: string; mediaType: string; cover: boolean } };
/* eslint-disable @typescript-eslint/no-explicit-any */
const mediasToForm = sync.mediasToForm as (m: unknown[]) => ServerMedia;
const planMediaChanges = sync.planMediaChanges as (before: ServerMedia | null, form: any) => MediaStep[];
const applyMediaOp = sync.applyMediaOp as (state: ServerMedia | null, step: any, newId?: string | null) => ServerMedia;
const toAddonBody = sync.toAddonBody as (a: any) => unknown;
const toPackageBody = sync.toPackageBody as (pkg: any, executionType: string, tier: string) => unknown;
const toServiceBody = sync.toServiceBody as (f: any) => Record<string, unknown>;
/* eslint-enable @typescript-eslint/no-explicit-any */

type Tr = (key: string, values?: Record<string, string | number>) => string;
export type Errors = Partial<Record<"title" | "categoryId" | "description" | "price" | "addons" | "faqs" | "cover" | "video", string>>;

const isStored = (url?: string) => typeof url === "string" && /^\/medias\/[^/]+\/content$/.test(url);

/** Loi cua 1 buoc (key tu dien serviceValidation hoac serviceForm.errors). */
export function validateStep(step: Step, f: ServiceForm, tv: Tr, te: Tr): Errors {
  const e: Errors = {};
  if (step === "overview") {
    const title = validateTitle(f.title, tv);
    if (title) e.title = title;
    if (!f.categoryId) e.categoryId = te("category");
  }
  if (step === "pricing") {
    const price = validatePrice(f.price, tv);
    if (price) e.price = price;
    const addons = validateAddons(f.addons, tv);
    if (addons) e.addons = addons;
  }
  if (step === "description") {
    const desc = validateDescription(f.description, tv);
    if (desc) e.description = desc;
    if (f.faqs.some((q) => !q.question.trim() || !q.answer.trim())) e.faqs = te("faq");
  }
  if (step === "gallery") {
    if (!f.cover) e.cover = te("cover");
    else if (!f.cover.file && !isHttpUrl(f.cover.url) && !isStored(f.cover.url)) e.cover = te("coverUrl");
    if (f.video && !f.video.file && !isHttpUrl(f.video.url) && !isStored(f.video.url)) e.video = te("videoUrl");
  }
  return e;
}

/** Buoc dau tien con loi (de nhay toi khi bam Dang). */
export function firstInvalidStep(f: ServiceForm, tv: Tr, te: Tr): Step | null {
  for (const s of STEPS) if (Object.keys(validateStep(s, f, tv, te)).length) return s;
  return null;
}

type Page<T> = { result?: { data?: T[] } };
type RawPackage = ReturnType<typeof toPackages>[number];
type RawAddon = { addOnId?: string; name?: string; description?: string; price?: number; status?: string };

/** Tai dich vu dang sua -> form + trang thai server. */
export async function loadService(serviceId: string): Promise<{ form: ServiceForm; server: ServerState; title: string }> {
  const [serviceRes, packagesRes, mediasRes, addonsRes, faqsRes] = await Promise.all([
    catalogApi.getService(serviceId),
    catalogApi.getPackages(serviceId).catch(() => null),
    catalogApi.getMedias(serviceId, 0, 50).catch(() => null),
    catalogApi.getAddons(serviceId, 0, 50).catch(() => null),
    catalogApi.getFaqs(serviceId).catch(() => null),
  ]);
  const s = (serviceRes as { result?: Record<string, unknown> })?.result;
  if (!s) throw new Error("Service not found");
  const rawPackages = pageItems(packagesRes as Page<{ packageId?: string; revisionLimit?: number | null }>) as { packageId?: string; revisionLimit?: number | null }[];
  const pkg = (toPackages(rawPackages) as RawPackage[])[0];
  const revisionLimit = rawPackages.find((p) => p.packageId === pkg?.id)?.revisionLimit;
  const media = mediasToForm(pageItems(mediasRes as Page<unknown>));
  const addons = (pageItems(addonsRes as Page<RawAddon>) as RawAddon[]).filter((a) => a.addOnId && (!a.status || a.status === "ACTIVE"));
  const faqs = ((faqsRes as { result?: { question: string; answer: string }[] })?.result ?? []);
  const executionType = s.executionType === "ONSITE" ? "ONSITE" : "DIGITAL";
  const form: ServiceForm = {
    ...emptyForm(),
    title: String(s.title ?? ""),
    categoryId: String(s.categoryId ?? ""),
    executionType,
    description: String(s.description ?? ""),
    price: pkg ? Number(pkg.price) : Number(s.basePrice) || "",
    days: pkg?.deliveryDays || 3,
    minutes: pkg?.durationMinute || 60,
    revisions: !pkg ? "2" : revisionLimit == null ? "" : String(revisionLimit),
    addons: addons.map((a) => ({ key: newKey(), id: a.addOnId, name: a.name ?? "", desc: a.description ?? "", price: Number(a.price) || 0 })),
    faqs: faqs.map((q) => ({ key: newKey(), question: q.question, answer: q.answer })),
    cover: media.cover,
    gallery: media.gallery,
    video: media.video,
  };
  return {
    form,
    title: form.title,
    server: {
      serviceId,
      status: String(s.status ?? "DRAFT"),
      packageId: pkg?.id ?? null,
      packageName: pkg?.name ?? "",
      addonIds: addons.map((a) => a.addOnId as string),
      media,
      pendingMediaDelete: null,
      faqsSaved: true,
    },
  };
}

type SaveResult = { serviceId: string; status: string };

/**
 * Luu toan bo form. `server` la ref: moi buoc xong la ghi lai ngay, nen neu loi giua chung
 * thi lan luu sau khong tao trung dich vu / add-on / anh. `patchForm` gan id server vao dong moi.
 */
export async function saveService(
  f: ServiceForm,
  server: { current: ServerState },
  opts: { publish: boolean; packageName: string; patchForm: (fn: (f: ServiceForm) => ServiceForm) => void },
): Promise<SaveResult> {
  const sv = server.current;
  const body = toServiceBody({ ...f, packages: { basic: { price: f.price } } });
  if (sv.serviceId) {
    await catalogApi.updateService(sv.serviceId, { ...body, basePrice: undefined });
  } else {
    const res = await catalogApi.createService(body);
    const id = (res as { result?: { serviceId?: string } })?.result?.serviceId;
    if (!id) throw new Error("Missing service id");
    sv.serviceId = id;
    sv.status = "DRAFT";
  }
  const id = sv.serviceId!;

  const pkgBody = toPackageBody({ title: sv.packageName || opts.packageName, desc: "", days: f.days, minutes: f.minutes, rev: f.revisions, price: f.price }, f.executionType, "basic");
  if (sv.packageId) await catalogApi.updatePackage(sv.packageId, pkgBody);
  else {
    const res = await catalogApi.createPackage(id, pkgBody);
    sv.packageId = (res as { result?: { packageId?: string } })?.result?.packageId ?? null;
  }

  const kept = new Set(f.addons.filter((a) => a.id).map((a) => a.id));
  for (const row of f.addons) {
    const addonBody = toAddonBody(row);
    if (row.id) await catalogApi.updateAddon(row.id, addonBody);
    else {
      const res = await catalogApi.createAddon(id, addonBody);
      const newId = (res as { result?: { addOnId?: string } })?.result?.addOnId;
      if (newId) {
        sv.addonIds = [...sv.addonIds, newId];
        kept.add(newId);
        opts.patchForm((x) => ({ ...x, addons: x.addons.map((a) => (a.key === row.key ? { ...a, id: newId } : a)) }));
      }
    }
  }
  for (const addonId of sv.addonIds.filter((x) => !kept.has(x))) {
    await catalogApi.deleteAddon(addonId);
    sv.addonIds = sv.addonIds.filter((x) => x !== addonId);
  }

  if (sv.pendingMediaDelete) {
    await catalogApi.deleteMedia(sv.pendingMediaDelete);
    sv.pendingMediaDelete = null;
  }
  const mediaForm = {
    coverImage: f.cover?.file ? "" : f.cover?.url ?? "",
    coverFile: f.cover?.file ?? null,
    gallery: f.gallery.map((g) => ({ id: g.id, url: g.url, file: g.file })),
    videoUrl: f.video?.file ? "" : f.video?.url ?? "",
    videoFile: f.video?.file ?? null,
  };
  for (const step of planMediaChanges(sv.media, mediaForm)) {
    if (step.op === "upload" || step.op === "create") {
      const res = step.op === "upload" ? await catalogApi.uploadMedia(id, step.file, step.body.cover) : await catalogApi.createMedia(id, step.body);
      const saved = (res as { result?: { serviceMediaId?: string; url?: string; sha256?: string; sizeBytes?: number } })?.result;
      if (!saved?.serviceMediaId || !saved.url) throw new Error("Missing media id");
      const stored = step.op === "upload" || Boolean(saved.sha256 || saved.sizeBytes);
      sv.media = applyMediaOp(sv.media, { op: "create", stored, body: { ...step.body, url: saved.url } }, saved.serviceMediaId);
      const item: MediaItem = { id: saved.serviceMediaId, url: saved.url, ...(stored ? { stored: true } : {}) };
      if (step.body.cover) opts.patchForm((x) => ({ ...x, cover: item }));
      else if (step.body.mediaType === "VIDEO") opts.patchForm((x) => ({ ...x, video: item }));
      else if (step.file) opts.patchForm((x) => ({ ...x, gallery: x.gallery.map((g) => (g.file === step.file ? item : g)) }));
      if (step.replaceId) {
        sv.pendingMediaDelete = step.replaceId;
        await catalogApi.deleteMedia(step.replaceId);
        sv.pendingMediaDelete = null;
      }
    } else {
      if (step.op === "update") await catalogApi.updateMedia(step.id, step.body);
      else await catalogApi.deleteMedia(step.id);
      sv.media = applyMediaOp(sv.media, step);
    }
  }
  // Anh gallery nhap bang URL: lay id server theo URL de lan luu sau khong tao lai.
  opts.patchForm((x) => ({ ...x, gallery: x.gallery.map((g) => (g.id || !sv.media ? g : { ...g, id: sv.media.gallery.find((m) => m.url === g.url?.trim())?.id })) }));

  const faqs = f.faqs.map((q) => ({ question: sanitizeText(q.question), answer: q.answer.trim() })).filter((q) => q.question && q.answer);
  if (faqs.length || sv.faqsSaved) {
    await catalogApi.saveFaqs(id, faqs);
    sv.faqsSaved = true;
  }

  if (opts.publish && sv.status !== "PUBLISHED") {
    await catalogApi.setServiceStatus(id, "PUBLISHED");
    sv.status = "PUBLISHED";
  }
  return { serviceId: id, status: sv.status };
}
