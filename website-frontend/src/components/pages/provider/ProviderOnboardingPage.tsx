"use client";

import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import { useEffect, useState } from "react";
import { BadgeCheck, FileCheck, UploadCloud, X } from "lucide-react";
import Image from "next/image";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import { providerApi, verificationApi, toProvider, useAuthToken } from "../../shell/backend";
import styles from "./ProviderOnboardingPage.module.css";

export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
};

function stripHtml(s: unknown): string {
  return String(s ?? "").replace(/<[^>]*>/g, "");
}

function sanitizeText(s: unknown): string {
  return stripHtml(s).replace(/\s+/g, " ").trim();
}

type Provider = ReturnType<typeof toProvider>;
type LoadState = "loading" | "needs-login" | "none" | "has-profile" | "error";

type VerificationRecord = {
  providerVerificationId?: string;
  id?: string;
  verificationType?: string;
  documentType?: string;
  verificationStatus?: string;
  status?: string;
  submittedAt?: string;
  verifiedAt?: string;
  createdAt?: string;
};

// Keys of the "misc" dictionary, translated with tr() at render.
const STATUS_TEXT: Record<string, string> = {
  PENDING: "m1686",
  VERIFIED: "m1687",
  REJECTED: "m1688",
  SUSPENDED: "m1689"
};

export default function ProviderOnboardingPage({
  onNavigate,
  onShowToast
}: PageProps) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const kyc = useTranslations("kyc");
  const token = useAuthToken();
  const [result, setResult] = useState<{
    token: string;
    state: LoadState;
    provider: Provider | null;
  } | null>(null);

  const state: LoadState = !token ? "needs-login" : result?.token === token ? result.state : "loading";
  const provider = result?.token === token ? result.provider : null;

  // Onboarding profile inputs
  const [providerType, setProviderType] = useState<"INDIVIDUAL" | "COMPANY">("INDIVIDUAL");
  const [businessName, setBusinessName] = useState("");
  const [bio, setBio] = useState("");
  const [agreed, setAgreed] = useState(false);

  // KYC CCCD inputs
  const [documentType, setDocumentType] = useState<"CCCD" | "PASSPORT">("CCCD");
  const [cccdNumber, setCccdNumber] = useState("");
  const [frontImage, setFrontImage] = useState("");
  const [backImage, setBackImage] = useState("");
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);

  // Verifications list from verificationApi
  const [verifications, setVerifications] = useState<VerificationRecord[]>([]);
  const [verifSubmitting, setVerifSubmitting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    businessName?: string;
    bio?: string;
    agreed?: string;
    cccdNumber?: string;
    form?: string;
  }>({});

  const loadVerifications = async () => {
    try {
      const res = (await verificationApi.getMy(0, 20)) as {
        result?: { data?: VerificationRecord[] } | VerificationRecord[];
      };
      const list = (res?.result && "data" in res.result ? res.result.data : res?.result) || [];
      setVerifications(Array.isArray(list) ? list : []);
    } catch {
      setVerifications([]);
    }
  };

  // An existing profile (any status) replaces the form with its status and loads verifications.
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;

    providerApi.getMyProfile().then((res: { result?: unknown }) => {
      if (cancelled) return;
      if (res?.result) {
        setResult({
          token,
          state: "has-profile",
          provider: toProvider(res.result)
        });
        loadVerifications();
      } else {
        setResult({
          token,
          state: "none",
          provider: null
        });
      }
    }).catch((err: { status?: number }) => {
      if (cancelled) return;
      // 404 / 400 = PROVIDER_PROFILE_NOT_EXISTED → show the form.
      const next: LoadState = err?.status === 401 ? "needs-login" : err?.status === 404 || err?.status === 400 ? "none" : "error";
      setResult({
        token,
        state: next,
        provider: null
      });
    });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>, isFront: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      onShowToast(uiCopy('ce73421e36a'));
      return;
    }
    if (isFront) setFrontFile(file);
    else setBackFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        if (isFront) setFrontImage(reader.result);
        else setBackImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const cleanBusiness = sanitizeText(businessName);
    const cleanBio = sanitizeText(bio);
    const cleanCccd = sanitizeText(cccdNumber);

    const next: typeof errors = {};
    if (cleanBusiness.length < 5 || cleanBusiness.length > 100) {
      next.businessName = tr("m1348");
    }
    if (cleanBio.length < 20) {
      next.bio = tr("m1349");
    }
    if (cleanCccd && !/^\d{9,12}$/.test(cleanCccd)) {
      next.cccdNumber = uiCopy('ce927d9554a');
    }
    if (!agreed) {
      next.agreed = tr("m1350");
    }
    setErrors(next);
    if (next.businessName ?? next.bio ?? next.agreed ?? next.cccdNumber) return;

    setSubmitting(true);
    try {
      const res = await providerApi.createProfile({
        providerType,
        businessName: cleanBusiness,
        bio: cleanBio
      });

      // Submit KYC CCCD verification if provided
      let kycWarning = false;
      if (cleanCccd || frontFile || backFile) {
        try {
          const docTypeStr = cleanCccd ? `${documentType}: ${cleanCccd}` : documentType;
          const verifRes = await verificationApi.submit({
            verificationType: "IDENTITY_CARD",
            documentType: docTypeStr
          });
          const verificationId = (verifRes as { result?: { providerVerificationId?: string } })?.result?.providerVerificationId;
          if (verificationId) {
            for (const file of [frontFile, backFile]) {
              if (file) await verificationApi.uploadDocument(verificationId, file);
            }
          }
        } catch {
          kycWarning = true;
        }
      }

      setResult({
        token,
        state: "has-profile",
        provider: res?.result ? toProvider(res.result) : null
      });
      await loadVerifications();
      onShowToast(kycWarning ? kyc("uploadFailed") : tr("m1351"));
    } catch (err) {
      setErrors({
        form: tr("m1464", {
          p0: (err as Error)?.message || tr("m1303")
        })
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Submit KYC CCCD standalone verification for existing profile
  const submitKycVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCccd = sanitizeText(cccdNumber);
    if (!cleanCccd || !/^\d{9,12}$/.test(cleanCccd)) {
      setErrors({ cccdNumber: uiCopy('ca2a68406b3') });
      return;
    }
    setErrors({});
    setVerifSubmitting(true);
    try {
      const docTypeStr = `${documentType}: ${cleanCccd}`;
      const verifRes = await verificationApi.submit({
        verificationType: "IDENTITY_CARD",
        documentType: docTypeStr
      });
      const verificationId = (verifRes as { result?: { providerVerificationId?: string } })?.result?.providerVerificationId;
      let uploadWarning = "";
      if (verificationId) {
        for (const file of [frontFile, backFile]) {
          if (!file) continue;
          try {
            await verificationApi.uploadDocument(verificationId, file);
          } catch (uploadErr) {
            uploadWarning = (uploadErr as Error)?.message || uiCopy('c7a3e1b3cbb');
            break;
          }
        }
      }
      setCccdNumber("");
      if (!uploadWarning) {
        setFrontImage("");
        setBackImage("");
        setFrontFile(null);
        setBackFile(null);
      }
      await loadVerifications();
      onShowToast(uploadWarning ? kyc("uploadFailed") : uiCopy('c29c53b01d7'));
    } catch (err) {
      onShowToast((err as Error)?.message || uiCopy('c8fdf54e253'));
    } finally {
      setVerifSubmitting(false);
    }
  };

  // Withdraw / Remove pending verification
  const handleWithdrawVerification = async (id: string) => {
    setActionLoadingId(id);
    try {
      await verificationApi.remove(id);
      setVerifications(prev => prev.filter(v => (v.providerVerificationId || v.id) !== id));
      await loadVerifications();
      onShowToast(uiCopy('c1945270969'));
    } catch (err) {
      onShowToast((err as Error)?.message || uiCopy('cdad01a79db'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const hasPendingVerification = verifications.some(
    v => (v.verificationStatus || v.status) === "PENDING"
  );
  const isVerifiedProvider = provider?.verificationStatus === "VERIFIED" || verifications.some(
    v => (v.verificationStatus || v.status) === "VERIFIED"
  );

  if (state !== "none") {
    return (
      <main className={styles.wrap}>
        <div className={styles.card}>
          <h1 className={styles.title}>
            <BadgeCheck size={24} className={styles.titleIcon} aria-hidden="true" />
            {tr("m1357")}
          </h1>
          {state === "loading" ? <p className={styles.sub}>{tr("m1358")}</p> : null}
          {state === "needs-login" ? (
            <>
              <p className={styles.sub}>{tr("m1359")}</p>
              <button type="button" className={styles.submit} onClick={() => onNavigate("login")}>
                {tr("m32")}
              </button>
            </>
          ) : null}
          {state === "error" ? (
            <p className={styles.error} role="alert">
              {tr("m1360")}
            </p>
          ) : null}

          {state === "has-profile" ? (
            <>
              <button type="button" className={styles.submit} onClick={() => onNavigate("verification-center")}>{kyc("openCenter")}</button>
              <p className={styles.sub}>
                {tr("m47")}
                <strong>{provider?.name}</strong>
                {tr("m1361")}
                <strong>{provider?.verificationStatus ?? "PENDING"}</strong>
              </p>
              <p className={styles.sub}>
                {tr(STATUS_TEXT[provider?.verificationStatus ?? "PENDING"] ?? STATUS_TEXT.PENDING)}
              </p>

              {/* KYC CCCD Section */}
              <div className={styles.kycSection}>
                <div className={styles.kycTitle}>
                  <FileCheck size={20} color="var(--wg-primary)" />
                  <span>{uiCopy('c1925977854')}</span>
                </div>

                {hasPendingVerification && (
                  <div style={{ padding: "10px", background: "#fef3c7", borderRadius: "8px", color: "#92400e", fontSize: "0.88rem" }}>
                    {uiCopy('c14923d648f')}</div>
                )}

                {isVerifiedProvider && (
                  <div style={{ padding: "10px", background: "#dcfce7", borderRadius: "8px", color: "#166534", fontSize: "0.88rem" }}>
                    {uiCopy('cf9d340f4c2')}</div>
                )}

                {/* Danh sách hồ sơ đã gửi */}
                {verifications.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--wg-text)" }}>
                      {uiCopy('c9ffbfb1e5b')}</span>
                    {verifications.map((v) => {
                      const id = v.providerVerificationId || v.id || "";
                      const vStatus = v.verificationStatus || v.status || "PENDING";
                      const dateStr = v.submittedAt || v.createdAt;
                      return (
                        <div key={id} className={styles.verifCard}>
                          <div className={styles.verifHeader}>
                            <strong>{v.documentType || uiCopy('ce1011422c5')}</strong>
                            <span
                              className={
                                vStatus === "VERIFIED"
                                  ? styles.statusVerified
                                  : vStatus === "REJECTED"
                                  ? styles.statusRejected
                                  : styles.statusPending
                              }
                            >
                              {vStatus === "VERIFIED" ? uiCopy('c85de354583') : vStatus === "REJECTED" ? uiCopy('c689925ab9b') : uiCopy('cdd36bf2ae6')}
                            </span>
                          </div>
                          {dateStr && (
                            <span style={{ fontSize: "0.78rem", color: "var(--wg-text-secondary)" }}>
                              {uiCopy('c450468ba11')}{" "}{new Date(dateStr).toLocaleString("vi-VN")}
                            </span>
                          )}
                          {vStatus === "PENDING" && (
                            <button
                              type="button"
                              className={styles.withdrawBtn}
                              disabled={actionLoadingId === id}
                              onClick={() => handleWithdrawVerification(id)}
                            >
                              {actionLoadingId === id ? uiCopy('cfbcda777c5') : uiCopy('cf4a332eaee')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Form nộp CCCD nếu chưa có hồ sơ PENDING hoặc bị từ chối */}
                {!hasPendingVerification && !isVerifiedProvider && (
                  <form onSubmit={submitKycVerification} className={styles.form} style={{ marginTop: "8px" }}>
                    <label className={styles.field}>
                      <span>{uiCopy('c8cf10897d5')}</span>
                      <select value={documentType} onChange={(e) => setDocumentType(e.target.value as "CCCD" | "PASSPORT")}>
                        <option value="CCCD">{uiCopy('c97988e967a')}</option>
                        <option value="PASSPORT">{uiCopy('c3836ccacab')}</option>
                      </select>
                    </label>

                    <label className={styles.field}>
                      <span>{uiCopy('c002b2ea15e')}</span>
                      <input
                        type="text"
                        placeholder={uiCopy('c16e19c8472')}
                        value={cccdNumber}
                        onChange={(e) => setCccdNumber(e.target.value)}
                        aria-invalid={errors.cccdNumber ? true : undefined}
                      />
                      {errors.cccdNumber ? <em className={styles.error}>{errors.cccdNumber}</em> : null}
                    </label>

                    <div className={styles.uploadGrid}>
                      <div className={styles.uploadBox}>
                        <span>{uiCopy('c33a961e10b')}</span>
                        {frontImage ? (
                          <div className={styles.previewContainer}>
                            <Image src={frontImage} alt={uiCopy('c6ea2ecd8e3')} width={240} height={110} unoptimized className={styles.previewImg} />
                            <button type="button" className={styles.removeImgBtn} onClick={() => { setFrontImage(""); setFrontFile(null); }}>
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <label className={styles.uploadDrop}>
                  <UploadCloud size={20} aria-hidden="true" />
                  <span>{uiCopy('kycChooseImage')}</span>
                  <small>{uiCopy('kycImageHint')}</small>
                  <input type="file" accept="image/*" className={styles.uploadInput} onChange={(e) => handleImageFile(e, true)} />
                </label>
                        )}
                      </div>

                      <div className={styles.uploadBox}>
                        <span>{uiCopy('c6a96f849f7')}</span>
                        {backImage ? (
                          <div className={styles.previewContainer}>
                            <Image src={backImage} alt={uiCopy('c7ebc3cc4ba')} width={240} height={110} unoptimized className={styles.previewImg} />
                            <button type="button" className={styles.removeImgBtn} onClick={() => { setBackImage(""); setBackFile(null); }}>
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <label className={styles.uploadDrop}>
                  <UploadCloud size={20} aria-hidden="true" />
                  <span>{uiCopy('kycChooseImage')}</span>
                  <small>{uiCopy('kycImageHint')}</small>
                  <input type="file" accept="image/*" className={styles.uploadInput} onChange={(e) => handleImageFile(e, false)} />
                </label>
                        )}
                      </div>
                    </div>

                    <button type="submit" className={styles.submit} disabled={verifSubmitting}>
                      {verifSubmitting ? uiCopy('c1c975b2ff7') : uiCopy('c8fa83f3120')}
                    </button>
                  </form>
                )}
              </div>

              <div style={{ display: "flex", gap: "10px", marginTop: "16px", flexWrap: "wrap" }}>
                <button type="button" className={styles.submit} style={{ flex: 1 }} onClick={() => onNavigate("provider-profile")}>
                  {uiCopy('c5e5586706b')}</button>
                {provider?.verificationStatus === "VERIFIED" ? (
                  <button type="button" className={styles.submit} style={{ flex: 1 }} onClick={() => onNavigate("my-services")}>
                    {tr("m176")}
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </main>
    );
  }

  return (
    <main className={styles.wrap}>
      <div className={styles.card}>
        <h1 className={styles.title}>
          <BadgeCheck size={24} className={styles.titleIcon} aria-hidden="true" />
          {tr("m1357")}
        </h1>
        <p className={styles.sub}>{tr("m1566")}</p>
        <form onSubmit={submit} noValidate className={styles.form}>
          <label className={styles.field}>
            <span>{tr("m272")}</span>
            <select value={providerType} onChange={(e) => setProviderType(e.target.value as "INDIVIDUAL" | "COMPANY")}>
              <option value="INDIVIDUAL">{tr("m226")}</option>
              <option value="COMPANY">{tr("m225")}</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>{tr("m1363")}</span>
            <input
              type="text"
              autoFocus
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder={tr("m1353")}
              aria-invalid={errors.businessName ? true : undefined}
            />
            {errors.businessName ? <em className={styles.error}>{errors.businessName}</em> : null}
          </label>
          <label className={styles.field}>
            <span>{tr("m1364")}</span>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={tr("m1354")}
              rows={4}
              aria-invalid={errors.bio ? true : undefined}
            />
            {errors.bio ? <em className={styles.error}>{errors.bio}</em> : null}
          </label>

          {/* KYC CCCD Upload Section */}
          <div className={styles.kycSection}>
            <div className={styles.kycTitle}>
              <UploadCloud size={20} color="var(--wg-primary)" />
              <span>{uiCopy('cd3482bc807')}</span>
            </div>

            <label className={styles.field}>
              <span>{uiCopy('c8cf10897d5')}</span>
              <select value={documentType} onChange={(e) => setDocumentType(e.target.value as "CCCD" | "PASSPORT")}>
                <option value="CCCD">{uiCopy('c97988e967a')}</option>
                <option value="PASSPORT">{uiCopy('c3836ccacab')}</option>
              </select>
            </label>

            <label className={styles.field}>
              <span>{uiCopy('cc11a258944')}</span>
              <input
                type="text"
                placeholder={uiCopy('c01804dbdb0')}
                value={cccdNumber}
                onChange={(e) => setCccdNumber(e.target.value)}
                aria-invalid={errors.cccdNumber ? true : undefined}
              />
              {errors.cccdNumber ? <em className={styles.error}>{errors.cccdNumber}</em> : null}
            </label>

            <div className={styles.uploadGrid}>
              <div className={styles.uploadBox}>
                <span>{uiCopy('c18d4261325')}</span>
                {frontImage ? (
                  <div className={styles.previewContainer}>
                    <Image src={frontImage} alt={uiCopy('c6ea2ecd8e3')} width={240} height={110} unoptimized className={styles.previewImg} />
                    <button type="button" className={styles.removeImgBtn} onClick={() => { setFrontImage(""); setFrontFile(null); }}>
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label className={styles.uploadDrop}>
                  <UploadCloud size={20} aria-hidden="true" />
                  <span>{uiCopy('kycChooseImage')}</span>
                  <small>{uiCopy('kycImageHint')}</small>
                  <input type="file" accept="image/*" className={styles.uploadInput} onChange={(e) => handleImageFile(e, true)} />
                </label>
                )}
              </div>

              <div className={styles.uploadBox}>
                <span>{uiCopy('c6a42bfa7c4')}</span>
                {backImage ? (
                  <div className={styles.previewContainer}>
                    <Image src={backImage} alt={uiCopy('c7ebc3cc4ba')} width={240} height={110} unoptimized className={styles.previewImg} />
                    <button type="button" className={styles.removeImgBtn} onClick={() => { setBackImage(""); setBackFile(null); }}>
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label className={styles.uploadDrop}>
                  <UploadCloud size={20} aria-hidden="true" />
                  <span>{uiCopy('kycChooseImage')}</span>
                  <small>{uiCopy('kycImageHint')}</small>
                  <input type="file" accept="image/*" className={styles.uploadInput} onChange={(e) => handleImageFile(e, false)} />
                </label>
                )}
              </div>
            </div>
          </div>

          <label className={styles.check}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            {tr("m1365")}
          </label>
          {errors.agreed ? <em className={styles.error}>{errors.agreed}</em> : null}
          {errors.form ? (
            <em className={styles.error} role="alert">
              {errors.form}
            </em>
          ) : null}
          <button type="submit" className={styles.submit} disabled={submitting}>
            {submitting ? tr("m699") : tr("m635")}
          </button>
        </form>
      </div>
    </main>
  );
}
