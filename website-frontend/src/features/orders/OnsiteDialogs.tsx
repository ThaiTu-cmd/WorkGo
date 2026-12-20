"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { Camera, ImagePlus, MapPin, MapPinOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { evidenceApi, evidenceErrorMessage } from "@/marketplace/api/evidenceApi";
import { orderApi, orderErrorMessage } from "@/marketplace/api/orderApi";
import { compressImage } from "@/marketplace/utils/compressImage";
import { type EvidencePhase, type Order, EVIDENCE_PHASES, unwrap, useRefreshOrder } from "./api";
import styles from "./OrderFlow.module.css";

type DialogProps = { order: Order; open: boolean; onOpenChange: (open: boolean) => void };

/** Nguoi ban den noi, nhap ma 6 so khach dua: CONFIRMED -> IN_PROGRESS. */
export function CheckinDialog({ order, open, onOpenChange }: DialogProps) {
  const t = useTranslations("orders.checkin");
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const [code, setCode] = useState("");

  const send = useMutation({
    meta: { silent: true },
    mutationFn: () => orderApi.checkin(order.orderId, code),
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("done") });
      onOpenChange(false);
      setCode("");
      await refresh();
    },
  });

  return (
    <Modal
      open={open}
      onOpenChange={(v) => !send.isPending && onOpenChange(v)}
      dismissible={!send.isPending}
      size="sm"
      title={t("title")}
      description={t("help")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button loading={send.isPending} disabled={code.length !== 6} onClick={() => send.mutate()}>{t("submit")}</Button>
        </>
      }
    >
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); if (code.length === 6) send.mutate(); }}>
        <Input
          className={styles.codeInput}
          label={t("code")}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          size="lg"
          value={code}
          onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); send.reset(); }}
          error={send.isError ? orderErrorMessage(send.error) : undefined}
          autoFocus
        />
        <p className={styles.muted}>{t("timeNote")}</p>
      </form>
    </Modal>
  );
}

// Anh co lastModified trong 24h coi nhu vua chup: dung lam thoi diem chup.
const FRESH_PHOTO_MS = 24 * 3_600_000;
type Geo = { status: "loading" } | { status: "denied" } | { status: "ok"; latitude: number; longitude: number };
type Photo = { dataUrl: string; capturedAt: string; fileId?: string };

/** Nguoi ban them anh bang chung (truoc / trong / sau / su co), kem vi tri neu cho phep. */
export function EvidenceDialog({ order, open, onOpenChange, defaultPhase }: DialogProps & { defaultPhase: EvidencePhase }) {
  return open ? <EvidenceDialogBody order={order} open onOpenChange={onOpenChange} defaultPhase={defaultPhase} /> : null;
}

function EvidenceDialogBody({ order, onOpenChange, defaultPhase }: DialogProps & { defaultPhase: EvidencePhase }) {
  const t = useTranslations("orders.evidence");
  const toast = useToast();
  const refresh = useRefreshOrder(order.orderId);
  const [phase, setPhase] = useState<EvidencePhase>(defaultPhase);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [pickError, setPickError] = useState("");
  const [geo, setGeo] = useState<Geo>({ status: "loading" });
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      queueMicrotask(() => setGeo({ status: "denied" }));
      return;
    }
    let alive = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => alive && setGeo({ status: "ok", latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => alive && setGeo({ status: "denied" }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
    return () => { alive = false; };
  }, []);

  const pick = async (file?: File) => {
    if (!file) return;
    setPickError("");
    setPreparing(true);
    try {
      const dataUrl = await compressImage(file);
      const fresh = Date.now() - file.lastModified < FRESH_PHOTO_MS;
      setPhoto({ dataUrl, capturedAt: new Date(fresh ? file.lastModified : Date.now()).toISOString() });
    } catch (err) {
      setPickError(err instanceof Error ? err.message : t("pickFailed"));
    } finally {
      setPreparing(false);
    }
  };

  const send = useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      if (!photo) throw new Error(t("pickFirst"));
      let fileId = photo.fileId;
      if (!fileId) {
        const blob = await (await fetch(photo.dataUrl)).blob();
        const file = new File([blob], "evidence.jpg", { type: blob.type });
        fileId = unwrap<{ storedFileId?: string }>(await orderApi.uploadFile(order.orderId, "WORK_EVIDENCE", file))?.storedFileId;
        if (!fileId) throw new Error(t("uploadFailed"));
        setPhoto({ ...photo, fileId });
      }
      return evidenceApi.createEvidence(order.orderId, {
        phase,
        fileId,
        capturedAt: photo.capturedAt,
        ...(geo.status === "ok" ? { latitude: geo.latitude, longitude: geo.longitude } : {}),
      });
    },
    onSuccess: async () => {
      toast.show({ tone: "success", message: t("done") });
      onOpenChange(false);
      await refresh();
    },
  });

  const busy = send.isPending || preparing;
  return (
    <Modal
      open
      onOpenChange={(v) => !send.isPending && onOpenChange(v)}
      dismissible={!send.isPending}
      title={t("addTitle")}
      description={t("addHelp")}
      footer={
        <>
          <Button variant="secondary" disabled={send.isPending} onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button loading={send.isPending} disabled={!photo || busy} onClick={() => send.mutate()}>{t("upload")}</Button>
        </>
      }
    >
      <div className={styles.form}>
        <fieldset className={styles.fieldset}>
          <legend className={styles.fieldLabel}>{t("phase")}</legend>
          <div className={styles.phasePick}>
            {EVIDENCE_PHASES.map((p) => (
              <label key={p} className={clsx(styles.choice, phase === p && styles.choiceOn)}>
                <input type="radio" name="phase" value={p} checked={phase === p} disabled={send.isPending} onChange={() => setPhase(p)} />
                <span>{t(`phases.${p}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>{t("photo")}</span>
          {photo ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- anh vua chon (data URL), khong qua next/image */}
              <img className={styles.preview} src={photo.dataUrl} alt={t("previewAlt")} />
              <div><Button variant="ghost" size="sm" disabled={busy} onClick={() => gallery.current?.click()}>{t("change")}</Button></div>
            </>
          ) : (
            <div className={styles.pickRow}>
              <button type="button" className={styles.drop} disabled={busy} onClick={() => camera.current?.click()}>
                <Camera size={18} aria-hidden="true" />
                <span>{t("takePhoto")}</span>
              </button>
              <button type="button" className={styles.drop} disabled={busy} onClick={() => gallery.current?.click()}>
                <ImagePlus size={18} aria-hidden="true" />
                <span>{preparing ? t("preparing") : t("choosePhoto")}</span>
              </button>
            </div>
          )}
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          {pickError && <p className={styles.error} role="alert">{pickError}</p>}
        </div>

        <p className={styles.muted} role="status">
          {geo.status === "ok" ? <MapPin size={14} aria-hidden="true" /> : <MapPinOff size={14} aria-hidden="true" />}{" "}
          {geo.status === "loading" ? t("geoLoading") : geo.status === "ok" ? t("geoOk") : t("geoDenied")}
        </p>
        {send.isError && (
          <p className={styles.error} role="alert">
            {send.error instanceof Error && !("code" in send.error) ? send.error.message : evidenceErrorMessage(send.error)}
          </p>
        )}
      </div>
    </Modal>
  );
}
