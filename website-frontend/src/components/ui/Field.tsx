"use client";

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import styles from "./Field.module.css";

interface FieldOwnProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Shows a "*" after the label; the control also gets `required`. */
  required?: boolean;
  className?: string;
}

interface FieldShellProps extends FieldOwnProps {
  id: string;
  children: ReactNode;
}

/** Label + control + hint/error, shared by Input, Textarea and Select. */
function FieldShell({ id, label, hint, error, required, className, children }: FieldShellProps) {
  return (
    <div className={clsx(styles.field, className)}>
      {label && (
        <label htmlFor={id} className={styles.label}>
          {label}
          {required && <span className={styles.required} aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-msg`} className={styles.error} role="alert">{error}</p>
      ) : hint ? (
        <p id={`${id}-msg`} className={styles.hint}>{hint}</p>
      ) : null}
    </div>
  );
}

function controlA11y(id: string, error: ReactNode, hint: ReactNode) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? `${id}-msg` : undefined,
  } as const;
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size">, FieldOwnProps {
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
  size?: "md" | "lg";
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, required, className, leftIcon, rightSlot, size = "md", id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <FieldShell id={inputId} label={label} hint={hint} error={error} required={required} className={className}>
      <div className={clsx(styles.control, styles[size], error && styles.invalid, rest.disabled && styles.disabled)}>
        {leftIcon && <span className={styles.icon}>{leftIcon}</span>}
        <input ref={ref} id={inputId} required={required} className={styles.input} {...controlA11y(inputId, error, hint)} {...rest} />
        {rightSlot && <span className={styles.rightSlot}>{rightSlot}</span>}
      </div>
    </FieldShell>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldOwnProps {}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, required, className, id, rows = 4, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <FieldShell id={inputId} label={label} hint={hint} error={error} required={required} className={className}>
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        required={required}
        className={clsx(styles.textarea, error && styles.invalid)}
        {...controlA11y(inputId, error, hint)}
        {...rest}
      />
    </FieldShell>
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size">, FieldOwnProps {
  options: SelectOption[];
  placeholder?: string;
  size?: "md" | "lg";
}

/** Native <select> styled like Input: keyboard and mobile pickers work for free. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, required, className, id, options, placeholder, size = "md", ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <FieldShell id={inputId} label={label} hint={hint} error={error} required={required} className={className}>
      <div className={clsx(styles.control, styles[size], error && styles.invalid, rest.disabled && styles.disabled)}>
        <select ref={ref} id={inputId} required={required} className={styles.select} {...controlA11y(inputId, error, hint)} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
          ))}
        </select>
        <ChevronDown size={16} className={styles.chevron} aria-hidden="true" />
      </div>
    </FieldShell>
  );
});
