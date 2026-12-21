import clsx from "clsx";
import { formatAdminInitials } from "../adminFilter";
import styles from "./AdminAvatar.module.css";

type Props = {
  name: string;
  variant?: "default" | "account";
  className?: string;
};

export function AdminAvatar({ name, variant = "default", className }: Props) {
  return (
    <span
      className={clsx(styles.avatar, variant === "account" && styles.account, className)}
      aria-hidden="true"
    >
      {formatAdminInitials(name)}
    </span>
  );
}
