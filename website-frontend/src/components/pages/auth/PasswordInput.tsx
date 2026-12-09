"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import styles from "./PasswordInput.module.css";

export type PasswordInputProps = Omit<React.ComponentPropsWithRef<"input">, "type"> & {
  invalid?: boolean;
  leftIcon?: React.ReactNode;
  inputClassName?: string;
  showLabel?: string;
  hideLabel?: string;
};

/** Password input with an accessible show/hide visibility toggle button. */
export default function PasswordInput({
  invalid,
  leftIcon,
  inputClassName,
  showLabel = "Hiện mật khẩu",
  hideLabel = "Ẩn mật khẩu",
  className,
  disabled,
  "aria-invalid": ariaInvalid,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  const inputClasses = [
    styles.input,
    leftIcon ? styles.inputWithLeftIcon : "",
    inputClassName ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const toggleLabel = visible ? hideLabel : showLabel;

  return (
    <div className={className ? `${styles.wrap} ${className}` : styles.wrap}>
      {leftIcon ? (
        <span className={styles.leftIcon} aria-hidden="true">
          {leftIcon}
        </span>
      ) : null}
      <input
        {...rest}
        type={visible ? "text" : "password"}
        disabled={disabled}
        aria-invalid={ariaInvalid ?? (invalid ? true : undefined)}
        className={inputClasses}
      />
      <button
        type="button"
        className={styles.toggleBtn}
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={toggleLabel}
        aria-pressed={visible}
        title={toggleLabel}
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
