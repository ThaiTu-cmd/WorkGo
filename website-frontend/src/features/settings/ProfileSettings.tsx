"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import RequireAuth from "@/components/layout/RequireAuth";
import { Button, Input, Select, Skeleton, Textarea, useToast } from "@/components/ui";
import { emailSchema, nameSchema, phoneSchema } from "@/components/pages/auth/authValidation";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { formatVnd } from "@/lib/format";
import { localizedPagePath } from "@/lib/routes";
import { authApi, joinFullName } from "@/marketplace/api/authApi";
import { type MyInfo, profileKey, publicKey, result, updateProfile, useOverview } from "./api";
import { Avatar, SubmitError } from "./shared";
import styles from "./Settings.module.css";

export default function ProfileSettings() {
  return <RequireAuth><Profile /></RequireAuth>;
}

function Profile() {
  const query = useQuery({ queryKey: profileKey, queryFn: async () => result<MyInfo>(await authApi.getMyInfo()) });
  if (query.isPending) return <Skeleton height={380} />;
  if (query.isError) return <ApiErrorState error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  return <ProfileForm key={query.data.userId} user={query.data} />;
}

function Overview({ id }: { id: string }) {
  const t = useTranslations("accountSettings");
  const locale = useLocale();
  const { data } = useOverview(id);
  if (!data) return <Skeleton width={180} height={16} />;
  const parts = [
    data.orders != null && t("orders", { count: data.orders }),
    data.writtenReviews != null && t("written", { count: data.writtenReviews }),
    data.reviews != null && t("received", { count: data.reviews }),
    data.addresses != null && t("addressCount", { count: data.addresses }),
    data.balance != null && t("balance", { balance: formatVnd(data.balance, locale) }),
  ];
  return <p className={styles.muted}>{parts.filter(Boolean).join(" · ")}</p>;
}

function ProfileForm({ user }: { user: MyInfo }) {
  const t = useTranslations("accountSettings");
  const validation = useTranslations("authValidation");
  const locale = useLocale();
  const toast = useToast();
  const qc = useQueryClient();
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const uploadedAvatar = useRef<{ file: File; url: string } | null>(null);
  const [email, setEmail] = useState(user.email ?? "");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const save = useMutation({
    mutationFn: (data: FormData) => updateProfile(
      data,
      photo?.file ?? null,
      photo && uploadedAvatar.current?.file === photo.file ? uploadedAvatar.current.url : undefined,
      (url) => { if (photo) uploadedAvatar.current = { file: photo.file, url }; },
    ),
    meta: { silent: true },
    onSuccess: (updated) => {
      qc.setQueryData(profileKey, updated);
      void qc.invalidateQueries({ queryKey: publicKey(updated.userId) });
      void qc.invalidateQueries({ queryKey: ["identity", "user-name", updated.userId] });
      window.dispatchEvent(new CustomEvent("workgo-profile-changed", { detail: { name: joinFullName(updated) } }));
      uploadedAvatar.current = null;
      setPhoto(null);
      setEmail(updated.email ?? "");
      toast.show({ tone: "success", message: t("saved") });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = { name: nameSchema, phone: phoneSchema, email: emailSchema };
    const invalid: Record<string, string> = {};
    for (const [key, schema] of Object.entries(fields)) {
      const parsed = schema.safeParse(data.get(key));
      if (parsed.success) data.set(key, parsed.data);
      else invalid[key] = validation(parsed.error.issues[0].message);
    }
    setErrors(invalid);
    if (!Object.keys(invalid).length) save.mutate(data);
  }

  const gender = ["male", "female", "other"].map(value => ({ value, label: t(value) }));
  if (user.gender && !gender.some(g => g.value === user.gender)) {
    gender.push({ value: user.gender, label: user.gender });
  }
  const name = joinFullName(user);
  return (
    <form onSubmit={submit}>
      <fieldset disabled={save.isPending} className={styles.stack}>
        <div className={styles.intro}>
          <div className={styles.person}>
            <Avatar name={name} url={photo?.url ?? user.avatarUrl} />
            <div><h2>{name}</h2><Overview id={user.userId} /></div>
          </div>
          <label className={styles.upload}>
            {t("changePhoto")}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (!file.size || file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                toast.show({ tone: "danger", message: t("invalidPhoto") });
                return;
              }
              uploadedAvatar.current = null;
              setPhoto({ file, url: URL.createObjectURL(file) });
            }} />
          </label>
        </div>
        <div className={styles.fields}>
          <Input name="name" autoComplete="name" required label={t("name")} defaultValue={name} maxLength={201} error={errors.name} />
          <Input name="phone" autoComplete="tel" type="tel" required label={t("phone")} defaultValue={user.phone ?? ""} error={errors.phone} />
          <Input name="email" autoComplete="email" type="email" required label={t("email")} value={email}
            onChange={event => setEmail(event.target.value)} maxLength={254} error={errors.email}
            hint={email.trim().toLowerCase() !== (user.email ?? "").trim().toLowerCase() ? t("emailChangeHint") : undefined} />
          <Input name="dateOfBirth" type="date" autoComplete="bday" label={t("birthDate")} required={!!user.dateOfBirth} defaultValue={user.dateOfBirth ?? ""} />
          <Select name="gender" label={t("gender")} placeholder={t("unspecified")} options={gender} defaultValue={user.gender ?? ""} />
          <Input name="city" autoComplete="address-level1" label={t("city")} defaultValue={user.city ?? ""} maxLength={120} />
          <Input name="languages" label={t("languages")} defaultValue={user.languages ?? ""} maxLength={255} list="profile-languages" />
          <datalist id="profile-languages"><option value="Tiếng Việt" /><option value="English" /></datalist>
        </div>
        <Textarea name="bio" label={t("about")} defaultValue={user.bio ?? ""} maxLength={5000} />
        <SubmitError error={save.error} />
        <div className={styles.actions}>
          <Button asChild variant="secondary"><Link href={localizedPagePath(locale, "client-profile", { userId: user.userId })}>{t("publicView")}</Link></Button>
          <Button variant="dark" type="submit" loading={save.isPending}>{t("save")}</Button>
        </div>
      </fieldset>
    </form>
  );
}
