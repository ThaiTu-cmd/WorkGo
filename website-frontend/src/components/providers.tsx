"use client";

import { useEffect } from "react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { ToastProvider } from "@/components/ui/Toast";

interface ProvidersProps {
  children: React.ReactNode;
  locale: string;
  messages: AbstractIntlMessages;
}

export function Providers({ children, locale, messages }: ProvidersProps) {
  useEffect(() => { document.documentElement.lang=locale; }, [locale]);
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Ho_Chi_Minh">
      <ToastProvider>{children}</ToastProvider>
    </NextIntlClientProvider>
  );
}
