"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Button, Card, CardHeader, Input, Select, Textarea } from "@/components/ui";
import { localizedPagePath } from "@/lib/routes";
import type { HelpChannelItem } from "./content";
import styles from "./HelpPage.module.css";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function stripHtml(value: string): string {
  return value.replace(/<[^>]*>?/gm, "").trim();
}

export default function ContactForm({
  topics,
  channels,
}: {
  topics: string[];
  channels: HelpChannelItem[];
}) {
  const locale = useLocale();
  const t = useTranslations("help");
  const tr = useTranslations("misc");
  const uiCopy = useTranslations("ui");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState(topics[0] ?? tr("m1383"));
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = stripHtml(name);
    const cleanEmail = stripHtml(email);
    const cleanMessage = stripHtml(message);
    const nextErrors: { name?: string; email?: string; message?: string } = {};

    if (cleanName.length < 2 || cleanName.length > 80) nextErrors.name = tr("m1384");
    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 120) nextErrors.email = tr("m1385");
    if (cleanMessage.length < 10 || cleanMessage.length > 1000) nextErrors.message = tr("m1386");

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const subject = encodeURIComponent(topic);
    const body = encodeURIComponent(`${cleanName} (${cleanEmail})\n\n${cleanMessage}`);
    window.location.href = `mailto:support@workgo.vn?subject=${subject}&body=${body}`;
  };

  const quickLinks = [
    { label: tr("m913"), page: "faq" },
    { label: tr("m914"), page: "refund-policy" },
    { label: tr("m915"), page: "terms" },
  ];

  return (
    <div className={styles.contactGrid}>
      <Card padding="lg">
        <CardHeader title={t("contactFormTitle")} />
        <form onSubmit={onSubmit} className={styles.form} noValidate>
          <Input
            id="wg-contact-name"
            type="text"
            label={tr("m905")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr("m1388")}
            error={errors.name}
          />

          <Input
            id="wg-contact-email"
            type="email"
            label={tr("m906")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={uiCopy("c2a539d6520")}
            error={errors.email}
          />

          <Select
            id="wg-contact-topic"
            label={tr("m1397")}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            options={topics.map((item) => ({ value: item, label: item }))}
          />

          <Textarea
            id="wg-contact-message"
            rows={4}
            label={tr("m908")}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={tr("m1389")}
            error={errors.message}
          />

          <Button type="submit" variant="dark">{tr("contactOpenEmail")}</Button>
          <p className={styles.hint}>{tr("contactEmailNotice")}</p>
        </form>
      </Card>

      <div className={styles.contactAside}>
        <Card padding="md">
          <div className={styles.channelList}>
            {channels.map((channel) => (
              <div key={channel.title} className={styles.channelItem}>
                <h2 className={styles.channelTitle}>{channel.title}</h2>
                <p className={styles.channelValue}>{channel.value}</p>
                <p className={styles.channelNote}>{channel.note}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card padding="md">
          <CardHeader title={t("quickLinksTitle")} />
          <div className={styles.quickLinks}>
            {quickLinks.map((item) => (
              <Link key={item.page} href={localizedPagePath(locale, item.page)} className={styles.quickLink}>
                <span>{item.label}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
