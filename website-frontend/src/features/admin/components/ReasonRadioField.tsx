"use client";

import { useId } from "react";
import styles from "./ReasonRadioField.module.css";

type Props = {
  legend: string;
  options: readonly string[];
  otherLabel: string;
  otherPlaceholder: string;
  selected: string;
  customReason: string;
  error?: string | null;
  onSelect: (value: string) => void;
  onCustomChange: (value: string) => void;
};

export const OTHER_REASON = "__OTHER__";

export function resolveSelectedReason(selected: string, customReason: string): string {
  return selected === OTHER_REASON ? customReason.trim() : selected.trim();
}

export function ReasonRadioField({
  legend,
  options,
  otherLabel,
  otherPlaceholder,
  selected,
  customReason,
  error,
  onSelect,
  onCustomChange,
}: Props) {
  const groupName = useId();
  const errorId = useId();

  return (
    <fieldset className={styles.fieldset} aria-describedby={error ? errorId : undefined}>
      <legend className={styles.legend}>{legend}</legend>
      {options.map((option) => (
        <label
          key={option}
          className={styles.option}
          data-invalid={error && !selected ? "true" : undefined}
        >
          <input
            type="radio"
            name={groupName}
            value={option}
            checked={selected === option}
            onChange={() => onSelect(option)}
          />
          <span>{option}</span>
        </label>
      ))}
      <label
        className={styles.option}
        data-invalid={error && !selected ? "true" : undefined}
      >
        <input
          type="radio"
          name={groupName}
          value={OTHER_REASON}
          checked={selected === OTHER_REASON}
          onChange={() => onSelect(OTHER_REASON)}
        />
        <span>{otherLabel}</span>
      </label>

      {selected === OTHER_REASON && (
        <textarea
          className={styles.textarea}
          maxLength={1000}
          placeholder={otherPlaceholder}
          value={customReason}
          aria-label={otherLabel}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onCustomChange(event.target.value)}
        />
      )}

      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
