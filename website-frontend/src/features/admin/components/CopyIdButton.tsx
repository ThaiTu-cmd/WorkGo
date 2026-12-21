"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import styles from "./CopyIdButton.module.css";

type Props = {
  value: string;
  label: string;
  copiedMessage: string;
};

export function CopyIdButton({ value, label, copiedMessage }: Props) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.show({ tone: "success", message: copiedMessage });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt(label, value);
    }
  };

  return (
    <button
      type="button"
      className={styles.button}
      onClick={() => void handleCopy()}
      aria-label={label}
      title={label}
    >
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    </button>
  );
}
