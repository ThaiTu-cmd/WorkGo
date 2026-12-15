"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Paperclip, SendHorizontal, X } from "lucide-react";
import styles from "./MessagesPage.module.css";
const MAX_LENGTH = 5000;
const MAX_HEIGHT = 140;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'application/zip', 'video/mp4'];
type Props = {
  disabled?: boolean;
  onSend: (text: string, file: File | null) => Promise<boolean>;
};
export default function MessageComposer({
  disabled,
  onSend
}: Props) {
  const tr = useTranslations("misc");
  const chatTr = useTranslations("communication");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const resize = () => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  };
  const canSend = !disabled && !busy && (text.trim() !== "" || file !== null);
  const submit = async () => {
    if (!canSend) return;
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      if (await onSend(text.trim(), file)) {
        setText("");
        setFile(null);
        if (fileRef.current) fileRef.current.value = "";
        requestAnimationFrame(resize);
        areaRef.current?.focus();
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return <form className={styles.composer} onSubmit={e => {
    e.preventDefault();
    void submit();
  }}>
      {file && <div className={styles.fileChip}><span>{file.name}</span><button type="button" aria-label={chatTr("removeFile")} disabled={busy} onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}><X size={15} /></button></div>}
      {error && <p className={styles.composerError} role="alert">{error}</p>}
      <div className={styles.composerRow}>
        <input ref={fileRef} className={styles.fileInput} type="file" accept={FILE_TYPES.join(",")} disabled={disabled || busy} aria-label={chatTr("attach")} onChange={e => {
          const selected = e.target.files?.[0];
          if (!selected) return;
          if (!selected.size || selected.size > MAX_FILE_BYTES) { setError(chatTr("fileTooLarge")); e.target.value = ""; return; }
          if (!FILE_TYPES.includes(selected.type.toLowerCase())) { setError(chatTr("unsupportedFile")); e.target.value = ""; return; }
          setFile(selected);
          setError("");
        }} />
        <button type="button" className={styles.attachBtn} aria-label={chatTr("attach")} disabled={disabled || busy} onClick={() => fileRef.current?.click()}><Paperclip size={20} /></button>
        <textarea ref={areaRef} className={styles.composerInput} rows={1} value={text} maxLength={MAX_LENGTH} disabled={disabled || busy} placeholder={tr("m1249")} title={tr("m1250")} aria-label={tr("m1251")} onChange={e => {
        setText(e.target.value);
        resize();
      }} onKeyDown={e => {
        // isComposing: Vietnamese IMEs (Telex/VNI) confirm with Enter.
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          void submit();
        }
      }} />
        <button type="submit" className={styles.sendBtn} aria-label={tr("m1252")} disabled={!canSend}>
          <SendHorizontal size={20} />
        </button>
      </div>
    </form>;
}
