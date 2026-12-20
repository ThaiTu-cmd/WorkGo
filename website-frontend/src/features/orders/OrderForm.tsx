import { useId, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Modal, useToast, type ButtonVariant } from "@/components/ui";
import { apiErrorMessage, classifyApiError } from "@/lib/api/errors";
import { useRefreshOrder } from "./api";
import styles from "./OrderFlow.module.css";

type ActionProps = {
  orderId: string;
  label: string;
  description?: string;
  submitLabel?: string;
  success?: string;
  variant?: ButtonVariant;
  children?: ReactNode;
  submit: (values: Record<string, string>) => Promise<unknown>;
};

export function OrderForm({ orderId, label, description, submitLabel, variant = "secondary", children, success, submit }: ActionProps) {
  const id = useId();
  const t = useTranslations();
  const toast = useToast();
  const refresh = useRefreshOrder(orderId);
  const [open, setOpen] = useState(false);
  const send = useMutation({
    meta: { silent: true },
    mutationFn: submit,
    onSuccess: async () => {
      toast.show({ tone: "success", message: success || t("orderTools.updated") });
      setOpen(false);
      await refresh();
    },
    onError: (error) => {
      const { status } = classifyApiError(error);
      if (status === 409 || status === 503) return refresh();
    },
  });
  const { code, status } = classifyApiError(send.error);
  const message = Number(code) === 3041 ? t("orderWorkspace.insufficientFunds")
    : Number(code) === 3064 ? t("livePreview.meetUnavailable")
    : status === null && send.error ? send.error.message
    : apiErrorMessage(send.error, (key) => t(`apiErrors.${key}`));

  return (
    <>
      <Button variant={variant} className={styles.action} disabled={send.isPending} onClick={() => { send.reset(); setOpen(true); }}>{label}</Button>
      <Modal open={open} onOpenChange={(v) => !send.isPending && setOpen(v)} dismissible={!send.isPending}
        title={label} description={description} size={children ? "md" : "sm"}
        footer={<>
          <Button variant="secondary" disabled={send.isPending} onClick={() => setOpen(false)}>{t("orders.cancelAction")}</Button>
          <Button form={id} type="submit" variant={variant === "danger" ? "danger" : "dark"} loading={send.isPending} className={styles.action}>
            {submitLabel || t("orderTools.confirm")}
          </Button>
        </>}
      >
        <form id={id} className={styles.form} onSubmit={(event) => {
          event.preventDefault();
          if (send.isPending) return;
          const values: Record<string, string> = {};
          for (const field of event.currentTarget.elements) {
            if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) continue;
            const value = field.value.trim();
            if ((field.required && !value) || ("minLength" in field && value.length < field.minLength)) {
              field.setCustomValidity(t("orderTools.required"));
              field.reportValidity();
              return;
            }
            values[field.name] = value;
          }
          send.mutate(values);
        }} onInput={(event) => {
          const field = event.target;
          if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) field.setCustomValidity("");
        }}>
          {children}
          {send.isError && <p role="alert" className={styles.error}>{message}</p>}
        </form>
      </Modal>
    </>
  );
}
