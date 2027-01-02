"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { ChatMessage, ConversationRow, MessageStore } from "./types";

/** Hang hoi thoai kem tin cuoi cung, moi nhat o tren. Dung chung cho trang /inbox va bong bong chat. */
export function useConversationRows(store: MessageStore): ConversationRow[] {
  const t = useTranslations("inbox");
  return useMemo<ConversationRow[]>(() => {
    const lastById = new Map<string, ChatMessage>();
    for (const m of store.messages) {
      const prev = lastById.get(m.conversationId);
      if (!prev || prev.createdAt <= m.createdAt) lastById.set(m.conversationId, m);
    }
    return store.conversations
      .map((c) => ({ ...c, name: c.participantName || t("userFallback", { p0: c.participantId.slice(0, 6) }), last: lastById.get(c.id) ?? null }))
      .sort((a, b) => (b.last?.createdAt ?? b.lastMessageAt ?? "").localeCompare(a.last?.createdAt ?? a.lastMessageAt ?? ""));
  }, [store.conversations, store.messages, t]);
}
