"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import clsx from "clsx";
import { MessageCircle } from "lucide-react";
import { handOffChat } from "@/components/layout/SiteNav";
import { useAuthToken } from "@/components/shell/backend";
import { useToast } from "@/components/ui/Toast";
import { matchPath, stripLocale } from "@/lib/routes";
import { messageApi, messageErrorMessage, totalUnread } from "@/marketplace/api/messageApi";
import { useMessages } from "@/marketplace/hooks/useMessages";
import ConversationList from "@/features/inbox/ConversationList";
import ThreadPane from "@/features/inbox/ThreadPane";
import { useConversationRows } from "@/features/inbox/useConversationRows";
import type { ChatTarget, MessageStore } from "@/features/inbox/types";
import styles from "./ChatBubble.module.css";

type ChatBubbleApi = {
  /** Mo panel bong bong tai cuoc tro chuyen voi nguoi nay (nut "Lien he" o trang dich vu/ho so). */
  openChatWith: (target: ChatTarget) => void;
};

const ChatBubbleContext = createContext<ChatBubbleApi>({
  // Ngoai SiteChrome (khong co provider): quay ve cach cu — luu target roi mo trang /inbox day du.
  openChatWith: (target) => {
    handOffChat(target);
    const seg = window.location.pathname.split("/")[1];
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- fallback ngoai React, khong co router
    window.location.href = `/${seg === "en" ? "en" : "vi"}/inbox`;
  },
});

export function useChatBubble(): ChatBubbleApi {
  return useContext(ChatBubbleContext);
}

/**
 * Bong bong chat goc duoi-phai (kieu Messenger): bam de mo panel danh sach/khung chat
 * tai cho khong can roi trang. Chi hien khi da dang nhap, an o trang /inbox day du.
 */
export function ChatBubbleProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("chatBubble");
  const toast = useToast();
  const pathname = usePathname();
  const token = useAuthToken();
  const store = useMessages() as unknown as MessageStore;
  const rows = useConversationRows(store);
  const unread = totalUnread(store);

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const isInboxPage = (matchPath(stripLocale(pathname))?.page ?? "") === "messages";
  const showBubble = !!token && !isInboxPage;

  const active = rows.find((c) => c.id === activeId) ?? null;
  const thread = useMemo(
    () => (active ? store.messages.filter((m) => m.conversationId === active.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []),
    [store.messages, active],
  );

  const close = useCallback(() => {
    setOpen(false);
    fabRef.current?.focus();
  }, []);

  const openPanel = useCallback(() => {
    setMounted(true);
    setOpen(true);
  }, []);

  const openChatWith = (target: ChatTarget) => {
    setMounted(true);
    setOpen(true);
    setActiveId(null);
    void (async () => {
      try {
        const id = (await messageApi.openConversation(target)) as string;
        setActiveId(id);
      } catch (err) {
        toast.show({ tone: "danger", message: messageErrorMessage(err) });
      }
    })();
  };

  const api: ChatBubbleApi = { openChatWith };

  // Dua focus vao panel khi mo/chuyen man hinh (nut cu bi unmount nen focus de roi ve body).
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open, activeId]);

  if (!showBubble) {
    return <ChatBubbleContext.Provider value={api}>{children}</ChatBubbleContext.Provider>;
  }

  const fabLabel = unread > 0 ? t("unreadLabel", { count: unread }) : t("open");

  return (
    <ChatBubbleContext.Provider value={api}>
      {children}
      <div
        className={styles.wrap}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) close();
        }}
      >
        {mounted && (
          <section
            ref={panelRef}
            tabIndex={-1}
            className={clsx(styles.panel, !open && styles.panelClosed)}
            aria-label={t("panelLabel")}
            aria-hidden={!open || undefined}
            inert={!open || undefined}
          >
            {active ? (
              <ThreadPane
                key={active.id}
                conversation={active}
                messages={thread}
                hasOlder={!!store.hasOlder[active.id]}
                backHref={pathname}
                compact
                onBack={() => setActiveId(null)}
                onClose={close}
                visible={open}
              />
            ) : (
              <ConversationList
                rows={rows}
                store={store}
                activeId={null}
                onSelect={setActiveId}
                compact
                onClose={close}
              />
            )}
          </section>
        )}
        <span className={styles.fabWrap}>
          <button
            ref={fabRef}
            type="button"
            className={styles.fab}
            aria-label={fabLabel}
            aria-expanded={open}
            aria-haspopup="dialog"
            onClick={() => (open ? close() : openPanel())}
          >
            <MessageCircle size={26} aria-hidden="true" />
          </button>
          {unread > 0 && (
            <span className={styles.badge} aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
          )}
          <span className={styles.srOnly} role="status">{unread > 0 ? fabLabel : ""}</span>
        </span>
      </div>
    </ChatBubbleContext.Provider>
  );
}
