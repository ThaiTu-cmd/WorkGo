"use client";

import { useTranslations , useTranslations as useUiCopy } from "next-intl";
import type { ReactNode } from "react";
import styles from "./AuthSplitShell.module.css";

type Props = {
  mode: "login" | "register";
  onSwitch: () => void;
  variant: "modal" | "page";
  children: ReactNode;
};

export default function AuthSplitShell({ mode, onSwitch, variant, children }: Props) {
  const uiCopy = useUiCopy('ui');

  const tr = useTranslations("misc");
  const isRegister = mode === "register";

  return (
    <div className={`${styles.shell} ${styles[variant]} ${isRegister ? styles.register : ""}`} data-auth-mode={mode}>
      <div className={styles.formPane}>{children}</div>
      <aside className={styles.brandPane} aria-label="WorkGo">
        <div className={styles.brandTop} aria-hidden="true">
          <span>{uiCopy('c104ab9213e')}</span><strong>{uiCopy('c6cc8519b91')}</strong>
        </div>
        <div className={styles.brandContent}>
          <div className={styles.brandCopy} key={mode}>
            <span className={styles.eyebrow}>{tr("m1778")}</span>
            <h2>{isRegister ? tr("m16") : tr("m17")}</h2>
            <p>{isRegister ? tr("m18") : tr("m19")}</p>
          </div>
          <button type="button" className={styles.switchButton} onClick={onSwitch}>
            {isRegister ? tr("m32") : tr("m31")}
            <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className={styles.brandBottom} aria-hidden="true">
          <span>{tr("m122")}</span>
          <span>{tr("m124")}</span>
        </div>
      </aside>
    </div>
  );
}
