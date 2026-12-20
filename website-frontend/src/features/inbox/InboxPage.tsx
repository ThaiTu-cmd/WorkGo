"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { MessagesSquare } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import RequireAuth from "@/components/layout/RequireAuth";
import { takeChatHandoff } from "@/components/layout/SiteNav";
import { messageApi, messageErrorMessage } from "@/marketplace/api/messageApi";
import { useMessages } from "@/marketplace/hooks/useMessages";
import ConversationList from "./ConversationList";
import ThreadPane from "./ThreadPane";
import type { ChatMessage, ChatTarget, ConversationRow, MessageStore } from "./types";
import styles from "./Inbox.module.css";

/** /inbox: tin nhan giua khach va nguoi ban. `?c=<id>` la cuoc tro chuyen dang mo. */
export default function InboxPage() {
  return (
    <RequireAuth>
      <InboxContent />
    </RequireAuth>
  );
}

function InboxContent() {
  const t = useTranslations("inbox");
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const store = useMessages() as unknown as MessageStore;
  const activeId = sp.get("c");
  const [opening, setOpening] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const open = (id: string | null, replace = false) => {
    const url = id ? `${pathname}?c=${encodeURIComponent(id)}` : pathname;
    if (replace) router.replace(url);
    else router.push(url);
  };

  // Den tu nut "Lien he" o trang dich vu / ho so: tim hoac tao cuoc tro chuyen roi mo no.
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const target = takeChatHandoff<ChatTarget>();
    if (!target) return;
    void (async () => {
      setOpening(true);
      try {
        const id = (await messageApi.openConversation(target)) as string;
        router.replace(`${pathname}?c=${encodeURIComponent(id)}`);
      } catch (err) {
        toast.show({ tone: "danger", message: messageErrorMessage(err) });
      } finally {
        setOpening(false);
      }
    })();
    // Chi chay mot lan khi mo trang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = useMemo<ConversationRow[]>(() => {
    const lastById = new Map<string, ChatMessage>();
    for (const m of store.messages) {
      const prev = lastById.get(m.conversationId);
      if (!prev || prev.createdAt <= m.createdAt) lastById.set(m.conversationId, m);
    }
    return store.conversations
      .map((c) => ({ ...c, name: c.participantName || t("userFallback", { p0: c.participantId.slice(0, 6) }), last: lastById.get(c.id) ?? null }))
      .sort((a, b) => (b.last?.createdAt ?? b.lastMessageAt ?? "").localeCompare(a.last?.createdAt ?? a.lastMessageAt ?? ""));
  }, [store.conversations, store.messages, t]);

  const active = rows.find((c) => c.id === activeId) ?? null;
  const thread = useMemo(
    () => (active ? store.messages.filter((m) => m.conversationId === active.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []),
    [store.messages, active],
  );

  return (
    <div className={clsx("wg-container", styles.page)}>
      <div className={clsx(styles.shell, active && styles.chatOpen)}>
        <ConversationList
          rows={rows}
          store={store}
          activeId={active?.id ?? null}
          onSelect={(id) => open(id)}
          titleRef={titleRef}
        />
        {active ? (
          <ThreadPane key={active.id} conversation={active} messages={thread} hasOlder={!!store.hasOlder[active.id]} backHref={pathname} />
        ) : (
          <section className={clsx(styles.chatPane, styles.placeholder)} aria-live="polite">
            {opening ? <Spinner size={28} /> : <MessagesSquare size={44} strokeWidth={1.5} aria-hidden="true" />}
            <h2>{opening ? t("opening") : activeId && store.status === "ready" ? t("notFoundTitle") : t("selectTitle")}</h2>
            {!opening && <p>{activeId && store.status === "ready" ? t("notFoundText") : t("selectText")}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
