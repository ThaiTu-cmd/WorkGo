"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { useSession } from "@/lib/session";
import { useSiteNav } from "./SiteNav";

/**
 * Trang can dang nhap: chua dang nhap thi o lai URL nay, hien loi moi dang nhap va tu mo modal;
 * dang nhap xong noi dung hien luon (khong can chuyen trang).
 */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const t = useTranslations("shop");
  const session = useSession();
  const { openAuth } = useSiteNav();
  const asked = useRef(false);

  useEffect(() => {
    if (session.ready && !session.signedIn && !asked.current) {
      asked.current = true;
      openAuth("login");
    }
  }, [session.ready, session.signedIn, openAuth]);

  if (!session.ready) return <LoadingState />;
  if (!session.signedIn) {
    return (
      <div className="wg-container">
        <EmptyState
          icon={<Lock size={28} strokeWidth={1.75} />}
          title={t("signInTitle")}
          description={t("signInDescription")}
          action={
            <>
              <Button onClick={() => openAuth("login")}>{t("signIn")}</Button>
              <Button variant="secondary" onClick={() => openAuth("register")}>{t("join")}</Button>
            </>
          }
        />
      </div>
    );
  }
  return <>{children}</>;
}
