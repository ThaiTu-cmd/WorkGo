import type { ReactNode } from "react";
import styles from "./AdminDetailPair.module.css";

type Props = {
  label: ReactNode;
  value: ReactNode;
};

export function AdminDetailPair({ label, value }: Props) {
  return (
    <div className={styles.pair}>
      <span className={styles.label}>{label}</span>
      <strong className={styles.value}>{value}</strong>
    </div>
  );
}
