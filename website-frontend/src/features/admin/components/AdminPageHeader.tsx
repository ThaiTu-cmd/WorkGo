import type { ReactNode } from "react";
import styles from "./AdminPageHeader.module.css";

type Props = {
  breadcrumb: string;
  title: string;
  actions?: ReactNode;
};

export function AdminPageHeader({ breadcrumb, title, actions }: Props) {
  return (
    <div className={styles.heading}>
      <div>
        <p className={styles.breadcrumb}>{breadcrumb}</p>
        <h1>{title}</h1>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
