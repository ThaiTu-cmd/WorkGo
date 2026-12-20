"use client";

import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input, type InputProps } from "@/components/ui/Field";
import styles from "./Auth.module.css";

/** Input mat khau co nut hien/an. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<InputProps, "type" | "rightSlot">>(function PasswordField(props, ref) {
  const t = useTranslations("authUi");
  const [visible, setVisible] = useState(false);
  const label = visible ? t("hidePassword") : t("showPassword");
  return (
    <Input
      ref={ref}
      {...props}
      type={visible ? "text" : "password"}
      rightSlot={
        <button type="button" className={styles.eye} onClick={() => setVisible((v) => !v)} aria-label={label} aria-pressed={visible} title={label}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      }
    />
  );
});
