import type { HTMLAttributes, ReactNode } from "react";
import clsx from "clsx";
import styles from "./Card.module.css";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  padding?: "none" | "sm" | "md" | "lg";
  /** Lift + darker border on hover, for clickable cards. */
  interactive?: boolean;
  as?: "div" | "section" | "article" | "li";
}

export function Card({ padding = "md", interactive = false, as: Tag = "div", className, ...rest }: CardProps) {
  return (
    <Tag
      className={clsx(styles.card, styles[`pad-${padding}`], interactive && styles.interactive, className)}
      {...rest}
    />
  );
}

export interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, action, className }: CardHeaderProps) {
  return (
    <div className={clsx(styles.header, className)}>
      <div className={styles.headerText}>
        <h3 className={styles.title}>{title}</h3>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
