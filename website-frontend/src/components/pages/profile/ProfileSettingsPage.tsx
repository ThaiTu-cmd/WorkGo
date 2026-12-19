"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { UserCog } from "lucide-react";
import Image from "next/image";
import type { CatalogFilterParams, PageKey } from "../../shell/MarketplaceShell";
import { addressApi, authApi, identityMediaUrl, joinFullName, orderApi, paymentApi, splitFullName, trustApi, useAuthToken } from "../../shell/backend";
import { profileOverview } from "@/marketplace/api/profileOverview";
import styles from "./ProfileSettingsPage.module.css";
export type PageProps = {
  onNavigate: (page: PageKey, params?: CatalogFilterParams) => void;
  onShowToast: (message: string) => void;
};
export function stripHtml(s: unknown): string {
  return String(s ?? "").replace(/<[^>]*>/g, "");
}
export function sanitizeText(s: unknown): string {
  return stripHtml(s).replace(/\s+/g, " ").trim();
}

// identity-service UserResponse (GET /identity/users/myInfo).
type MyInfo = {
  userId: string;
  firstName?: string | null;
  lastName?: string | null;
  userName: string;
  email?: string | null;
  phone?: string | null;
  status?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  city?: string | null;
  languages?: string | null;
  createdAt?: string | null;
  roles?: { roleName?: string }[];
};
type LoadState = "loading" | "ready" | "needs-login" | "error";
export default function ProfileSettingsPage({
  onNavigate,
  onShowToast
}: PageProps) {
  const tr = useTranslations("misc");
  const profileTr = useTranslations('profileHub');
  const token = useAuthToken();
  const [result, setResult] = useState<{
    token: string;
    state: LoadState;
  } | null>(null);
  const state: LoadState = !token ? "needs-login" : result?.token === token ? result.state : "loading";
  const [me, setMe] = useState<MyInfo | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [city, setCity] = useState("");
  const [languages, setLanguages] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [tab, setTab] = useState<'edit' | 'overview'>('edit');
  const [overviewResult, setOverviewResult] = useState<{ key: string; data: ReturnType<typeof profileOverview> } | null>(null);
  const overviewKey = `${token}|${me?.userId ?? ''}`;
  const overview = overviewResult?.key === overviewKey ? overviewResult.data : null;
  const overviewLoading = tab === 'overview' && !overview;
  const [saving, setSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    email?: string;
  }>({});
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    authApi.getMyInfo().then((res: {
      result?: MyInfo;
    }) => {
      if (cancelled || !res?.result) return;
      const user = res.result;
      setMe(user);
      setName(joinFullName(user));
      setPhone(user.phone ?? "");
      setEmail(user.email ?? "");
      setBio(user.bio ?? "");
      setDateOfBirth(user.dateOfBirth ?? "");
      setGender(user.gender ?? "");
      setCity(user.city ?? "");
      setLanguages(user.languages ?? "");
      setAvatarUrl(user.avatarUrl ?? "");
      setResult({
        token,
        state: "ready"
      });
    }).catch((err: {
      status?: number;
    }) => {
      if (!cancelled) setResult({
        token,
        state: err?.status === 401 ? "needs-login" : "error"
      });
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!token || !me?.userId || state !== 'ready' || tab !== 'overview') return;
    let active = true;
    const key = `${token}|${me.userId}`;
    const requests = [
      orderApi.getMyOrders('CLIENT', 0, 1), paymentApi.getWallet(),
      addressApi.getMy(0, 1), trustApi.getClientReviews(me.userId, { page: 0, size: 1 }),
      trustApi.getMyReviews({ page: 0, size: 1 }),
    ];
    Promise.allSettled(requests).then(results => {
      if (!active) return;
      const value = (index: number) => results[index].status === 'fulfilled' ? results[index].value : null;
      const clientReviews = value(3) as { result?: { ratingCount?: number } } | null;
      setOverviewResult({ key, data: profileOverview(value(0), value(1), value(2), {
        result: clientReviews?.result ? { totalElements: clientReviews.result.ratingCount } : null,
      }, value(4)) });
    });
    return () => { active = false; };
  }, [token, me?.userId, state, tab]);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onShowToast(profileTr('avatarInvalid'));
      return;
    }
    setAvatarFile(file);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return;
    const cleanName = sanitizeText(name);
    const cleanPhone = sanitizeText(phone);
    const cleanEmail = sanitizeText(email);
    const next: typeof errors = {};
    if (cleanName.length < 2) next.name = tr("m1333");
    if (!/^0\d{9}$/.test(cleanPhone)) next.phone = tr("m1306");
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) next.email = profileTr('emailInvalid');
    setErrors(next);
    if (next.name || next.phone || next.email) return;
    setSaving(true);
    try {
      let nextAvatarUrl = avatarUrl;
      if (avatarFile) {
        const uploaded = await authApi.uploadProfileMedia(avatarFile, 'USER_AVATAR');
        nextAvatarUrl = identityMediaUrl(uploaded?.result?.url);
        if (!nextAvatarUrl) throw new Error(profileTr('avatarUploadFailed'));
      }
      const res = await authApi.updateMyInfo({
        ...splitFullName(cleanName),
        phone: cleanPhone,
        email: cleanEmail,
        avatarUrl: nextAvatarUrl || null,
        bio: bio.trim(), dateOfBirth: dateOfBirth || null, gender: gender.trim(),
        city: city.trim(), languages: languages.trim()
      });
      if (res?.result) { setMe(res.result); setAvatarUrl(res.result.avatarUrl ?? nextAvatarUrl); setAvatarFile(null); }
      onShowToast(tr("m1334"));
    } catch (err) {
      onShowToast(tr("m1463", {
        p0: (err as Error)?.message || tr("m1303")
      }));
    } finally {
      setSaving(false);
    }
  };
  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (passwordBusy) return;
    if (newPassword.length < 8 || newPassword !== confirmNewPassword) {
      setPasswordError(profileTr('passwordMismatch')); return;
    }
    setPasswordBusy(true); setPasswordError('');
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword(''); setNewPassword(''); setConfirmNewPassword('');
      await authApi.logout();
      onShowToast(profileTr('passwordChanged'));
      onNavigate('login');
    } catch (error) { setPasswordError((error as Error)?.message || profileTr('passwordFailed')); }
    finally { setPasswordBusy(false); }
  };
  if (state !== "ready") {
    return <main className={styles.wrap}>
        <div className={styles.card}>
          <h1 className={styles.title}>
            <UserCog size={24} className={styles.titleIcon} aria-hidden="true" />{tr("m1338")}</h1>
          {state === "loading" ? <p className={styles.sub}>{tr("m1339")}</p> : null}
          {state === "needs-login" ? <>
              <p className={styles.sub}>{tr("m1340")}</p>
              <div className={styles.needLoginActions}>
                <button type="button" className={styles.submit} onClick={() => onNavigate("login")}>{tr("m32")}</button>
              </div>
            </> : null}
          {state === "error" ? <p className={styles.error} role="alert">{tr("m1341")}</p> : null}
        </div>
      </main>;
  }
  const isProvider = me?.roles?.some(role => role.roleName === 'PROVIDER');
  // Provider tái xác minh có thể bị trả về trùng role: khử trùng trước khi render.
  const roleNames = [...new Set((me?.roles ?? []).map(role => role.roleName).filter((name): name is string => Boolean(name)))];
  // Bố cục ngang: cột trái là danh tính + điều hướng, cột phải là nội dung tab.
  return <main className={styles.wrap}>
      <div className={styles.layout}>
        <aside className={`${styles.card} ${styles.aside}`}>
          <h1 className={styles.title}>
            <UserCog size={24} className={styles.titleIcon} aria-hidden="true" />{tr("m1338")}</h1>
          {avatarUrl.trim() !== "" ? <Image className={styles.preview} src={sanitizeText(avatarUrl)} alt={tr("m1336")} width={96} height={96} unoptimized /> : null}
          <p className={styles.sub}>{tr("m46")} <strong>{me?.userName}</strong></p>
          {me?.email ? <p className={styles.sub}>{me.email}</p> : null}
          {me?.createdAt ? <p className={styles.sub}>{profileTr('joined')}: {new Date(me.createdAt).toLocaleDateString()}</p> : null}
          {roleNames.length ? <p className={styles.roleRow}>{roleNames.map(role => <span key={role} className={styles.roleChip}>{role}</span>)}</p> : null}
          {me?.status ? <p className={styles.sub}>{profileTr('status')}: {me.status}</p> : null}
          <div className={styles.tabs} role="tablist" aria-label={profileTr('title')}>
            <button type="button" role="tab" aria-selected={tab === 'edit'} onClick={() => setTab('edit')}>{profileTr('edit')}</button>
            <button type="button" role="tab" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>{profileTr('overview')}</button>
          </div>
          <div className={styles.footerLinks}>
            <button type="button" onClick={() => onNavigate("address-book")} className={styles.secondaryBtn}>
              {profileTr('addresses')}
            </button>
            <button type="button" onClick={() => onNavigate("orders")} className={styles.secondaryBtn}>{profileTr('orders')}</button>
            <button type="button" onClick={() => onNavigate("wallet")} className={styles.secondaryBtn}>{profileTr('wallet')}</button>
            <button type="button" onClick={() => onNavigate("review-form")} className={styles.secondaryBtn}>{profileTr('myReviews')}</button>
            <button type="button" onClick={() => onNavigate(isProvider ? "provider-profile" : "provider-onboarding")} className={styles.secondaryBtn}>
              {profileTr(isProvider ? 'providerProfile' : 'becomeProvider')}
            </button>
          </div>
        </aside>

        <div className={styles.content}>
          {tab === 'edit' ? <form onSubmit={submit} noValidate className={`${styles.card} ${styles.form} ${styles.formGrid}`}>
            <label className={`${styles.field} ${styles.full}`}>
              <span>{tr("m1342")}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarFileChange} style={{ minHeight: "auto", padding: "8px" }} />
              {avatarFile ? <span>{avatarFile.name}</span> : null}
            </label>
            <label className={styles.field}>
              <span>{tr("m295")}</span>
              <input type="text" autoFocus autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder={tr("m66")} aria-invalid={errors.name ? true : undefined} />
              {errors.name ? <em className={styles.error}>{errors.name}</em> : null}
            </label>
            <label className={styles.field}>
              <span>{tr("m1155")}</span>
              <input type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0901234567" inputMode="tel" aria-invalid={errors.phone ? true : undefined} />
              {errors.phone ? <em className={styles.error}>{errors.phone}</em> : null}
            </label>
            <label className={styles.field}><span>Email</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} aria-invalid={!!errors.email} />{errors.email ? <em className={styles.error}>{errors.email}</em> : null}</label>
            <label className={styles.field}><span>{profileTr('birthDate')}</span><input type="date" value={dateOfBirth} onChange={e => setDateOfBirth(e.target.value)} /></label>
            <label className={styles.field}><span>{profileTr('gender')}</span><input type="text" maxLength={20} value={gender} onChange={e => setGender(e.target.value)} /></label>
            <label className={styles.field}><span>{profileTr('city')}</span><input type="text" maxLength={120} value={city} onChange={e => setCity(e.target.value)} /></label>
            <label className={`${styles.field} ${styles.full}`}><span>{profileTr('languages')}</span><input type="text" maxLength={255} value={languages} onChange={e => setLanguages(e.target.value)} /></label>
            <label className={`${styles.field} ${styles.full}`}><span>{profileTr('bio')}</span><textarea value={bio} maxLength={5000} onChange={e => setBio(e.target.value)} /></label>
            <button type="submit" className={`${styles.submit} ${styles.full}`} disabled={saving}>
              {saving ? tr("m1130") : tr("m1337")}
            </button>
          </form> : <section className={`${styles.card} ${styles.overview}`} role="tabpanel" aria-label={profileTr('overview')}>
            {overviewLoading ? <p>{profileTr('loading')}</p> : <dl className={styles.stats}>
              <div><dt>{profileTr('orders')}</dt><dd>{overview?.orders ?? '—'}</dd></div>
              <div><dt>{profileTr('wallet')}</dt><dd>{overview?.balance == null ? '—' : `${overview.balance.toLocaleString('vi-VN')} ${overview.currency}`}</dd></div>
              <div><dt>{profileTr('addresses')}</dt><dd>{overview?.addresses ?? '—'}</dd></div>
              <div><dt>{profileTr('clientReviews')}</dt><dd>{overview?.reviews ?? '—'}</dd></div>
              <div><dt>{profileTr('myReviews')}</dt><dd>{overview?.writtenReviews ?? '—'}</dd></div>
            </dl>}
          </section>}
          {tab === 'edit' && <form onSubmit={changePassword} className={`${styles.card} ${styles.form} ${styles.formGrid}`}>
            <h2 className={styles.full}>{profileTr('changePassword')}</h2>
            <label className={`${styles.field} ${styles.full}`}><span>{profileTr('currentPassword')}</span><input type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} /></label>
            <label className={styles.field}><span>{profileTr('newPassword')}</span><input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label>
            <label className={styles.field}><span>{profileTr('confirmNewPassword')}</span><input type="password" autoComplete="new-password" required value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)} /></label>
            {passwordError && <p role="alert" className={`${styles.error} ${styles.full}`}>{passwordError}</p>}
            <button type="submit" className={`${styles.submit} ${styles.full}`} disabled={passwordBusy}>{profileTr('changePassword')}</button>
          </form>}
        </div>
      </div>
    </main>;
}
