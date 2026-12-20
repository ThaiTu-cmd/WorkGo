"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import RequireAuth from "@/components/layout/RequireAuth";
import { phoneSchema, sanitizeText } from "@/components/pages/auth/authValidation";
import { Button, EmptyState, Input, Modal, Skeleton, useToast } from "@/components/ui";
import { ApiErrorState } from "@/lib/api/ApiErrorState";
import { addressApi } from "@/marketplace/api/addressApi";
import { fromAddressForm, toAddress } from "@/marketplace/api/adapters";
import { addressPage, overviewKey } from "./api";
import { Pagination, SubmitError } from "./shared";
import styles from "./Settings.module.css";

type Address = ReturnType<typeof toAddress>;
type Dialog = { type: "edit"; address?: Address } | { type: "delete"; address: Address };
const addressesKey = ["identity", "addresses"] as const;

export default function AddressBook() {
  return <RequireAuth><Addresses /></RequireAuth>;
}

function Addresses() {
  const t = useTranslations("accountSettings");
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const query = useQuery({
    queryKey: [...addressesKey, page],
    queryFn: async () => {
      const response = addressPage(await addressApi.getMy(page, 10));
      return { rows: response.data.map(toAddress), total: response.totalPages };
    },
  });
  if (query.isPending) return <Skeleton height={220} />;
  if (query.isError) return <ApiErrorState error={query.error} onRetry={() => query.refetch()} retrying={query.isFetching} />;
  const { rows, total } = query.data;
  return (
    <>
      <div className={styles.row}>
        <h2>{t("book")}</h2>
        <Button variant="dark" onClick={() => setDialog({ type: "edit" })}>{t("addAddress")}</Button>
      </div>
      {!rows.length && <EmptyState title={t("noAddresses")} description={t("addressHint")} />}
      {rows.map(address => (
        <article key={address.id} className={styles.item}>
          <div className={styles.details}>
            <h3>{address.label}</h3>
            <strong>{address.receiver} · {address.phone}</strong>
            <p>{address.detail}</p>
            {address.note && <small>{address.note}</small>}
          </div>
          <div className={styles.actions}>
            <button className={styles.link} onClick={() => setDialog({ type: "edit", address })}>{t("edit")}</button>
            <button className={styles.link} onClick={() => setDialog({ type: "delete", address })}>{t("remove")}</button>
          </div>
        </article>
      ))}
      <Pagination page={page} total={total} onChange={setPage} />
      {dialog && <AddressDialog dialog={dialog} close={() => setDialog(null)} onSaved={() => {
        if (dialog.type === "delete" && rows.length === 1 && page > 0) setPage(page - 1);
        if (!dialog.address) setPage(0);
        setDialog(null);
      }} />}
    </>
  );
}

function AddressDialog({ dialog, close, onSaved }: { dialog: Dialog; close: () => void; onSaved: () => void }) {
  const t = useTranslations("accountSettings");
  const validation = useTranslations("authValidation");
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState("");
  const { address } = dialog;
  const deleting = dialog.type === "delete";
  const save = useMutation({
    meta: { silent: true },
    mutationFn: async (form: Record<string, string>) => {
      if (dialog.type === "delete") return addressApi.remove(dialog.address.id);
      const body = fromAddressForm(form);
      return address ? addressApi.update(address.id, body) : addressApi.create(body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: addressesKey });
      void qc.invalidateQueries({ queryKey: overviewKey });
      toast.show({ tone: "success", message: t(deleting ? "addressDeleted" : "addressSaved") });
      onSaved();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, sanitizeText(value)]));
    if (!deleting) {
      if ([form.label, form.receiver, form.city].some(value => value.length < 2) || form.line1.length < 5) return setError(t("invalidAddress"));
      const phone = phoneSchema.safeParse(form.phone);
      if (!phone.success) return setError(validation("phoneInvalid"));
      form.phone = phone.data;
    }
    setError("");
    save.mutate(form);
  }

  return (
    <Modal open onOpenChange={close} dismissible={!save.isPending} size={deleting ? "sm" : "lg"}
      title={t(deleting ? "deleteAddress" : address ? "editAddress" : "addAddress")}
      description={deleting ? t("confirmDelete", { name: address?.label }) : undefined}
      footer={<>
        <Button variant="secondary" disabled={save.isPending} onClick={close}>{t("cancel")}</Button>
        <Button type="submit" form="address-edit" variant={deleting ? "danger" : "dark"} loading={save.isPending}>
          {t(deleting ? "remove" : "saveAddress")}
        </Button>
      </>}>
      <form id="address-edit" className={styles.stack} onSubmit={submit}>
        {!deleting && <>
          <div className={styles.fields}>
            <Input name="label" label={t("label")} required maxLength={100} defaultValue={address?.label} />
            <Input name="receiver" label={t("receiver")} required maxLength={100} defaultValue={address?.receiver} />
            <Input name="phone" label={t("phone")} required type="tel" defaultValue={address?.phone} />
            <Input name="city" label={t("province")} required maxLength={100} defaultValue={address?.city} />
            <Input name="district" label={t("district")} maxLength={100} defaultValue={address?.district} />
            <Input name="ward" label={t("ward")} maxLength={100} defaultValue={address?.ward} />
          </div>
          <Input name="line1" label={t("line1")} required maxLength={255} defaultValue={address?.line1} />
          <Input name="note" label={t("note")} maxLength={255} defaultValue={address?.note} />
        </>}
        {error ? <p role="alert" className={styles.error}>{error}</p> : <SubmitError error={save.error} />}
      </form>
    </Modal>
  );
}
