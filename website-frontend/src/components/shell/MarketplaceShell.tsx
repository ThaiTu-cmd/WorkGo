"use client";

import { useTranslations as useUiCopy } from 'next-intl';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Header from "@/marketplace/components/common/Header/Header";
import HeroBanner from "@/marketplace/components/home/HeroBanner/HeroBanner";
import TrustedBy from "@/marketplace/components/home/TrustedBy/TrustedBy";
import FeaturedCategories from "@/marketplace/components/home/FeaturedCategories/FeaturedCategories";
import PopularServices from "@/marketplace/components/home/PopularServices/PopularServices";
import ValueProposition from "@/marketplace/components/home/ValueProposition/ValueProposition";
import HowItWorks from "@/marketplace/components/home/HowItWorks/HowItWorks";
import DualCTA from "@/marketplace/components/home/DualCTA/DualCTA";
import Footer from "@/marketplace/components/common/Footer/Footer";
import AuthModal from "@/marketplace/components/common/AuthModal/AuthModal";
import CatalogSearchPage from "@/marketplace/pages/CatalogSearch/CatalogSearchPage";
import ServiceDetailPage from "@/marketplace/pages/ServiceDetail/ServiceDetailPage";
import EmailChallengePage from '../pages/auth/EmailChallengePage';
import GoogleCallbackPage from '../pages/auth/GoogleCallbackPage';
import SavedServicesPage from "@/marketplace/pages/ServiceDetail/SavedServicesPage";
import MyServicesPage from "@/marketplace/pages/MyServices/MyServicesPage";
import ServiceSetupPage from "@/marketplace/pages/ServiceForm/ServiceSetupPage";
import { serviceEntryPage } from "@/marketplace/utils/postingEligibility";
import ServiceFormPage from "@/marketplace/pages/ServiceForm/ServiceFormPage";
import AvailabilityPage from "@/marketplace/pages/Availability/AvailabilityPage";
import CheckoutPage from "@/marketplace/pages/Checkout/CheckoutPage";
import OrderDashboardPage from "@/marketplace/pages/OrderDashboard/OrderDashboardPage";
import OrderPaymentPage from "@/marketplace/pages/OrderPayment/OrderPaymentPage";
import BookingSlotsPage from "@/marketplace/pages/BookingSlots/BookingSlotsPage";
import VerificationCenterPage from "@/marketplace/pages/VerificationCenter/VerificationCenterPage";
import { useRouter } from "next/navigation";
import RegisterPage from "../pages/auth/RegisterPage";
import LoginPage from "../pages/auth/LoginPage";
import AuthSplitShell from "../pages/auth/AuthSplitShell";
import ProfileSettingsPage from "../pages/profile/ProfileSettingsPage";
import ClientPublicProfilePage from "../pages/profile/ClientPublicProfilePage";
import AddressBookPage from "../pages/profile/AddressBookPage";
import ProviderOnboardingPage from "../pages/provider/ProviderOnboardingPage";
import ProviderProfilePage from "../pages/provider/ProviderProfilePage";
import JobListPage from "../pages/jobs/JobListPage";
import JobDetailPage from "../pages/jobs/JobDetailPage";
import NotificationsCenterPage from "../pages/notifications/NotificationsCenterPage";
import NotificationDetailPage from "../pages/notifications/NotificationDetailPage";
import JobPostPage from "../pages/jobs/JobPostPage";
import SubmitProposalPage from "../pages/jobs/SubmitProposalPage";
import ProposalReviewPage from "../pages/jobs/ProposalReviewPage";
import PaymentGatewayPage from "../pages/payment/PaymentGatewayPage";
import WalletPage from "../pages/payment/WalletPage";
import PayoutSettingsPage from "../pages/payment/PayoutSettingsPage";
import FinancePage, { type FinanceTab } from "../pages/finance/FinancePage";
import ReviewFormPage from "../pages/trust/ReviewFormPage";
import DisputeCenterPage from "../pages/trust/DisputeCenterPage";
import PublicInfoPage, { isPublicInfoPageKey, type PublicInfoPageKey } from "../pages/public/PublicInfoPage";
import { PUBLIC_INFO_PAGE_KEYS } from "../pages/public/publicInfoContent.js";
import NotFoundPage from "../pages/NotFoundPage";
import MessagesPage from "../pages/messages/MessagesPage";
import type { ChatTarget } from "../pages/messages/types";
import { readCheckoutDraft } from "./checkoutDraft";
import { getAccessToken, NOT_PROVIDER_MESSAGE } from "@/marketplace/api/axiosClient";
import { authApi } from "@/marketplace/api/authApi";
import { useAuthToken } from "@/marketplace/hooks/useAuthToken";
import { selectOrderId } from "@/marketplace/utils/orderNavigation";
import { decodeToken, hasRole } from "@/marketplace/utils/jwt";
import { Info } from "lucide-react";
import ScrollEnhancements from "../common/ScrollEnhancements";
import styles from "./MarketplaceShell.module.css";

export type CatalogFilterParams = {
  referenceType?: string;
  referenceId?: string;
  category?: string;
  executionType?: string;
  query?: string;
  jobId?: string;
  providerId?: string;
  userId?: string;
  orderId?: string;
  // "order-payment": payment to follow (otherwise the order's gateway picker).
  paymentId?: string;
  serviceId?: string;
  section?: string;
  // Finance hub pre-selected tab ("wallet" | "deposit" | "payout").
  tab?: string;
  // Top-up amount or deficit amount passed to payment-gateway
  amount?: string | number;
  // Top-up transaction ID for callback / polling
  topUpId?: string;
  // "messages": thread to open (created if this is the first contact).
  chat?: ChatTarget;
};

export type PageKey =
  | "home"
  | "catalog"
  | "detail"
  | "my-services"
  | "service-setup"
  | "service-form"
  | "availability"
  | "checkout"
  | "orders"
  | "order-payment"
  | "booking-slots"
  | "verification-center"
  | "admin-console"
  | "register"
  | "login"
  | "profile-settings"
  | "provider-onboarding"
  | "address-book"
  | "provider-profile"
  | "client-profile"
  | "job-list"
  | "job-detail"
  | "notifications"
  | "saved-services"
  | "password-reset"
  | "google-callback"
  | "email-verification"
  | "notification-detail"
  | "job-post"
  | "submit-proposal"
  | "proposal-review"
  | "payment-gateway"
  | "wallet"
  | "payout-settings"
  | "finance"
  | "review-form"
  | "dispute-center"
  | "how-it-works"
  | "escrow-protection"
  | "refund-policy"
  | "faq"
  | "verification-standards"
  | "package-rules"
  | "community"
  | "about"
  | "careers"
  | "terms"
  | "privacy"
  | "contact"
  | "messages"
  | PublicInfoPageKey;

const SECONDARY_PAGE_KEYS = new Set<string>([
  "register",
  "login",
  "profile-settings",
  "provider-onboarding",
  "address-book",
  "provider-profile",
  "client-profile",
  "job-list",
  "job-detail",
  "notifications",
  "saved-services",
  "password-reset",
  "google-callback",
  "email-verification",
  "notification-detail",
  "job-post",
  "submit-proposal",
  "proposal-review",
  "payment-gateway",
  "wallet",
  "payout-settings",
  "finance",
  "review-form",
  "dispute-center",
  ...PUBLIC_INFO_PAGE_KEYS,
  "messages",
]);

const CORE_PAGE_KEYS = new Set<string>([
  "home",
  "catalog",
  "detail",
  "my-services",
  "service-setup",
  "service-form",
  "availability",
  "checkout",
  "orders",
  "order-payment",
  "booking-slots",
  "verification-center",
  "admin-console",
]);

export const KNOWN_PAGE_KEYS = new Set<string>([...CORE_PAGE_KEYS, ...SECONDARY_PAGE_KEYS]);

// Account-only pages: a guest gets the sign-in modal instead of the page.
const AUTH_REQUIRED_PAGES = new Set<PageKey>([
  "orders",
  "order-payment",
  "messages",
  "finance",
  "service-form",
  "availability",
  "notifications",
  "notification-detail",
  "saved-services",
  "profile-settings",
  "address-book",
  "wallet",
  "payout-settings",
  "my-services",
  "verification-center",
  "dispute-center",
  "review-form",
  "booking-slots",
  "job-post",
  "submit-proposal",
  "proposal-review",
]);

function navigationRedirect(page: PageKey): PageKey | null {
  const token = getAccessToken();
  if (!token && AUTH_REQUIRED_PAGES.has(page)) return "home";
  if ((page === "service-form" || page === "availability") && !hasRole(token, "PROVIDER")) return "provider-onboarding";
  return null;
}

export function buildTargetUrl(page: PageKey, params: CatalogFilterParams = {}): string {
  if (typeof window === "undefined") return "";
  const q = new URLSearchParams();
  if (page !== "home") q.set("page", page);
  if (params.category && params.category !== "ALL") q.set("category", params.category);
  if (params.executionType && params.executionType !== "ALL") q.set("executionType", params.executionType);
  if (params.query) q.set("query", params.query);
  if (params.serviceId) q.set("serviceId", params.serviceId);
  if (params.jobId) q.set("jobId", params.jobId);
  if (params.providerId) q.set("providerId", params.providerId);
  if (params.userId) q.set("userId", params.userId);
  if (params.orderId) q.set("orderId", params.orderId);
  if (params.paymentId) q.set("paymentId", params.paymentId);
  if (params.amount) q.set("amount", String(params.amount));
  if (params.topUpId) q.set("topUpId", params.topUpId);
  if (params.referenceType) q.set("referenceType", params.referenceType);
  if (params.referenceId) q.set("referenceId", params.referenceId);
  if (params.tab) q.set("tab", params.tab);

  const pathname = window.location.pathname;
  const localePrefix = pathname.startsWith("/en") ? "/en" : "/vi";
  const qs = q.toString();
  const hash = params.section ? `#${params.section}` : "";
  return qs ? `${localePrefix}?${qs}${hash}` : `${localePrefix}${hash}`;
}

export function parseUrlParams(search: string = typeof window !== "undefined" ? window.location.search : ""): {
  page: PageKey;
  params: CatalogFilterParams;
} {
  const searchParams = new URLSearchParams(search);
  const pageParam = searchParams.get("page") as PageKey | null;
  const targetPage = pageParam && KNOWN_PAGE_KEYS.has(pageParam) ? pageParam : "home";

  const params: CatalogFilterParams = {
    category: searchParams.get("category") || "ALL",
    executionType: searchParams.get("executionType") || "ALL",
    query: searchParams.get("query") || "",
    serviceId: searchParams.get("serviceId") || "",
    jobId: searchParams.get("jobId") || "",
    providerId: searchParams.get("providerId") || "",
    userId: searchParams.get("userId") || "",
    orderId: searchParams.get("orderId") || "",
    paymentId: searchParams.get("paymentId") || "",
    amount: searchParams.get("amount") || undefined,
    topUpId: searchParams.get("topUpId") || undefined,
    tab: searchParams.get("tab") || "wallet",
    referenceType: searchParams.get("referenceType") || "",
    referenceId: searchParams.get("referenceId") || "",
  };

  return { page: serviceEntryPage(targetPage, params.serviceId) as PageKey, params };
}

// Explicit "home" visits while signed in: one-shot override for R7 redirect.
const HOME_INTENT_KEY = "workgo-home-intent";
// Đăng xuất làm SessionShell mount lại (đổi key), nên toast được báo qua sessionStorage.
const LOGGED_OUT_KEY = "workgo-logged-out";

type CategorySelection = {
  slug: string;
  executionType?: string;
  name: string;
};

type ServiceSelection = {
  serviceId: string;
};

type SavedService = {
  serviceId: string;
  title: string;
};

// Force instantaneous scroll to top regardless of CSS scroll-behavior: smooth on html/body
function scrollToTopInstant() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const root = document.documentElement;
  const body = document.body;
  const prevRootBehavior = root.style.scrollBehavior;
  const prevBodyBehavior = body ? body.style.scrollBehavior : "";

  root.style.scrollBehavior = "auto";
  if (body) body.style.scrollBehavior = "auto";

  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  root.scrollTop = 0;
  if (body) body.scrollTop = 0;

  requestAnimationFrame(() => {
    root.style.scrollBehavior = prevRootBehavior;
    if (body) body.style.scrollBehavior = prevBodyBehavior;
  });
}

// Marketplace SPA shell state machine (migrated from legacy App.jsx).
function AdminRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace(`/${window.location.pathname.startsWith('/en') ? 'en' : 'vi'}/admin`); }, [router]);
  return null;
}

type InitialRoute = { initialPage?: string; initialServiceId?: string };

export default function MarketplaceShell({ initialPage, initialServiceId }: InitialRoute = {}) {
  const sessionToken = useAuthToken();
  const claims = decodeToken(sessionToken);
  return <SessionShell key={claims?.userId || claims?.sub || sessionToken || "guest"} initialPage={initialPage} initialServiceId={initialServiceId} />;
}

function SessionShell({ initialPage, initialServiceId }: InitialRoute) {
  const uiCopy = useUiCopy('ui');

  const [currentPage, setCurrentPage] = useState<PageKey>(() => {
    if (typeof window !== "undefined") {
      const page = parseUrlParams(window.location.search).page;
      return navigationRedirect(page) ?? page;
    }
    if (initialPage && KNOWN_PAGE_KEYS.has(initialPage) && !AUTH_REQUIRED_PAGES.has(initialPage)) {
      return serviceEntryPage(initialPage, initialServiceId) as PageKey;
    }
    return "home";
  }); // 'home' | 'catalog' | 'detail' | 'my-services' | 'service-form' | 'availability' | 'checkout' | 'orders' + secondary feature pages
  const [previousPage, setPreviousPage] = useState<PageKey>("home");
  const [financeTab, setFinanceTab] = useState<FinanceTab>("wallet");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [selectedJobId, setSelectedJobId] = useState("");
  // Từ khoá mang theo khi chuyển tab Dịch vụ -> Việc làm.
  const [jobListQuery, setJobListQuery] = useState("");
  const [reference, setReference] = useState(()=>parseUrlParams().params);
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [selectedClientUserId, setSelectedClientUserId] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState("");
  // "order-payment": payment to follow, and the gateway verdict from /payment/result.
  const [selectedPaymentId, setSelectedPaymentId] = useState("");
  const [paymentResult, setPaymentResult] = useState("");
  // "messages": thread to open on arrival; the nonce remounts MessagesPage per navigation.
  const [chatTarget, setChatTarget] = useState<ChatTarget | null>(null);
  const [chatNonce, setChatNonce] = useState(0);
  // { service, pkg, addons } handed over by ServiceDetailPage "Tiếp tục đặt hàng".
  const [checkoutOrder, setCheckoutOrder] = useState<Record<string, unknown> | null>(null);
  const checkoutStorageKey = `workgo.checkout:${decodeToken(getAccessToken())?.userId ?? "guest"}`;
  useEffect(() => {
    let active = true;
    // A signed-in user must never inherit the previous session's in-memory draft.
    Promise.resolve().then(() => { if (active) setCheckoutOrder(null); });
    const order = readCheckoutDraft(sessionStorage, checkoutStorageKey) as Record<string, unknown> | null;
    if (order) Promise.resolve().then(() => {
      if (!active) return;
      setCheckoutOrder(order);
      setSelectedServiceId((order.service as { serviceId: string }).serviceId);
    });
    return () => { active = false; };
  }, [checkoutStorageKey]);
  // S4: offline state for the banner (M3) — refreshed on online/offline events.
  // SSR-safe: initial true matches server HTML (no banner); the real
  // navigator.onLine value syncs on mount to avoid hydration mismatch
  // (Node defines global navigator but navigator.onLine is undefined).
  const [isOnline, setIsOnline] = useState(true);
  useEffect(() => {
    // Sync browser-only navigator.onLine post-hydration so server HTML
    // (assumed online) matches first client render; avoids hydration
    // mismatch (Node's global navigator exists but onLine is undefined).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsOnline(navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);
  // Keep theme (data-theme + html class) in sync even on soft client navigations
  // (e.g. language switch via window.location.href), where beforeInteractive
  // scripts do not re-run.
  useLayoutEffect(() => {
    try {
      const saved = localStorage.getItem("workgo_theme");
      const t =
        saved === "light" || saved === "dark"
          ? saved
          : document.documentElement.getAttribute("data-theme") === "light"
            ? "light"
            : "dark";
      document.documentElement.setAttribute("data-theme", t);
      document.documentElement.classList.remove("light", "dark");
      document.documentElement.classList.add(t);
    } catch {
      // storage / DOM blocked
    }
  }, []);

  const [serviceFormMode, setServiceFormMode] = useState<"create" | "edit">("create");
  const [editServiceId, setEditServiceId] = useState<string | null>(null);
  const [catalogFilters, setCatalogFilters] = useState(() => {
    if (typeof window === "undefined") {
      return { category: "ALL", executionType: "ALL", query: "" };
    }
    const { page, params } = parseUrlParams(window.location.search);
    if (page === "catalog") {
      return {
        category: params.category || "ALL",
        executionType: params.executionType || "ALL",
        query: params.query || "",
      };
    }
    return { category: "ALL", executionType: "ALL", query: "" };
  });

  const [authModal, setAuthModal] = useState<"login" | "register" | null>(null);
  // F6: toast queue (max 3, newest on top) — showToast(message) signature unchanged.
  const [toasts, setToasts] = useState<Array<{ id: number; message: string }>>([]);
  const toastIdRef = useRef(0);
  const toastTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => Object.values(timers).forEach((t) => clearTimeout(t));
  }, []);

  const dismissToast = (id: number) => {
    const timer = toastTimersRef.current[id];
    if (timer) {
      clearTimeout(timer);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const showToast = useCallback((message: string) => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    toastTimersRef.current[id] = setTimeout(() => dismissToast(id), 3500);
  }, []);

  // Đổi URL về trang chủ TRƯỚC khi xoá token: SessionShell mount lại và đọc trang từ URL.
  const handleLogout = useCallback(() => {
    window.history.replaceState(null, "", buildTargetUrl("home"));
    setCurrentPage("home");
    try { window.sessionStorage.setItem(LOGGED_OUT_KEY, "1"); } catch { /* storage bị chặn: bỏ qua toast */ }
    void authApi.logout();
  }, []);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(LOGGED_OUT_KEY) !== "1") return;
      window.sessionStorage.removeItem(LOGGED_OUT_KEY);
    } catch { return; }
    showToast(uiCopy('loggedOut'));
  }, [showToast, uiCopy]);

  const showNavigationRestriction = useCallback((page: PageKey, redirect: PageKey) => {
    if (redirect === "home") {
      showToast(uiCopy(page === "messages" ? 'c95a55948f6' : page === "finance" ? 'ce73fc3737a' : 'c7033d4ec16'));
      setAuthModal("login");
    } else {
      showToast(NOT_PROVIDER_MESSAGE());
    }
  }, [showToast, uiCopy]);

  // 1. Mount effect: Sync with URL parameters or fallback to signed-in catalog
  useEffect(() => {
    if (typeof window === "undefined") return;

    let active = true;
    queueMicrotask(() => {
      if (!active) return;

      const search = window.location.search;
      const { page: targetPage, params: parsedParams } = parseUrlParams(search);
      const searchParams = new URLSearchParams(search);

      if (searchParams.has("page") && KNOWN_PAGE_KEYS.has(targetPage)) {
        const redirect = navigationRedirect(targetPage);
        if (redirect) {
          showNavigationRestriction(targetPage, redirect);
          setCurrentPage(redirect);
          window.history.replaceState(null, "", buildTargetUrl(redirect));
          return;
        }
        if (targetPage === "detail" && !parsedParams.serviceId) {
          showToast(uiCopy('cf6df5998f9'));
          setCurrentPage("catalog");
          return;
        }

        setCurrentPage(targetPage);
        if (targetPage === "service-setup") window.history.replaceState(null, "", buildTargetUrl("service-setup"));
        if (targetPage === "service-form" && parsedParams.serviceId) {
          setServiceFormMode("edit");
          setEditServiceId(parsedParams.serviceId);
        }
        if (targetPage === "catalog") {
          setCatalogFilters({
            category: parsedParams.category || "ALL",
            executionType: parsedParams.executionType || "ALL",
            query: parsedParams.query || "",
          });
        }
        if (parsedParams.serviceId) setSelectedServiceId(parsedParams.serviceId);
        if (targetPage === "job-list") setJobListQuery(parsedParams.query || "");
        if (parsedParams.jobId) setSelectedJobId(parsedParams.jobId);
        setSelectedProviderId(parsedParams.providerId || "");
        setSelectedClientUserId(parsedParams.userId || "");
        setSelectedOrderId(previous => selectOrderId(targetPage, parsedParams, previous));
        if (targetPage === "order-payment") {
          setSelectedOrderId(parsedParams.orderId || "");
          setSelectedPaymentId(parsedParams.paymentId || "");
          setPaymentResult(searchParams.get("result") || "");
        }
        if (parsedParams.tab) {
          const t = parsedParams.tab;
          if (t === "wallet" || t === "deposit" || t === "payout") setFinanceTab(t as FinanceTab);
        }
        return;
      }

      // R7: signed-in users without specific page param default to catalog
      if (getAccessToken()) {
        if (window.sessionStorage.getItem(HOME_INTENT_KEY)) {
          window.sessionStorage.removeItem(HOME_INTENT_KEY);
          return;
        }
        setCurrentPage("catalog");
      }
    });
    return () => { active = false; };
  }, [showNavigationRestriction, showToast, uiCopy]);

  // 2. Popstate effect: Listen to browser Back / Forward buttons
  useEffect(() => {
    if (typeof window === "undefined") return;

    const onPopState = () => {
      const { page: targetPage, params: parsedParams } = parseUrlParams(window.location.search);
      const redirect = navigationRedirect(targetPage);
      if (redirect) {
        showNavigationRestriction(targetPage, redirect);
        setCurrentPage(redirect);
        window.history.replaceState(null, "", buildTargetUrl(redirect));
        return;
      }
      setReference(parsedParams);
      setCurrentPage(targetPage);
      if (targetPage === "service-setup") window.history.replaceState(null, "", buildTargetUrl("service-setup"));
      if (targetPage === "service-form" && parsedParams.serviceId) {
        setServiceFormMode("edit");
        setEditServiceId(parsedParams.serviceId);
      }
      if (targetPage === "catalog") {
        setCatalogFilters({
          category: parsedParams.category || "ALL",
          executionType: parsedParams.executionType || "ALL",
          query: parsedParams.query || "",
        });
      }
      if (parsedParams.serviceId) setSelectedServiceId(parsedParams.serviceId);
      if (targetPage === "job-list") setJobListQuery(parsedParams.query || "");
      if (parsedParams.jobId) setSelectedJobId(parsedParams.jobId);
      setSelectedProviderId(parsedParams.providerId || "");
      setSelectedClientUserId(parsedParams.userId || "");
      setSelectedOrderId(previous => selectOrderId(targetPage, parsedParams, previous));
      if (targetPage === "order-payment") {
        setSelectedOrderId(parsedParams.orderId || "");
        setSelectedPaymentId(parsedParams.paymentId || "");
        setPaymentResult(new URLSearchParams(window.location.search).get("result") || "");
      }
      if (parsedParams.tab) {
        const t = parsedParams.tab;
        if (t === "wallet" || t === "deposit" || t === "payout") setFinanceTab(t as FinanceTab);
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [showNavigationRestriction]);

  // Deep links or back/forward into an account-only page while signed out: lock it.
  useEffect(() => {
    if (!AUTH_REQUIRED_PAGES.has(currentPage) || getAccessToken()) return;
    showToast(uiCopy('c7033d4ec16'));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAuthModal("login");
    setCurrentPage("home");
    window.history.replaceState(null, "", buildTargetUrl("home"));
  }, [currentPage, showToast, uiCopy]);

  // Reset scroll to top on every page change and manage landmark focus
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash && currentPage === "home") {
      return;
    }
    scrollToTopInstant();

    // A11y focus management: Focus main heading or main landmark on navigation
    requestAnimationFrame(() => {
      const mainHeading = document.querySelector<HTMLElement>("main h1, [role='main'] h1, h1");
      if (mainHeading) {
        if (!mainHeading.hasAttribute("tabindex")) {
          mainHeading.setAttribute("tabindex", "-1");
        }
        mainHeading.focus({ preventScroll: true });
      } else {
        const mainLandmark = document.querySelector<HTMLElement>("main, [role='main']");
        if (mainLandmark) {
          if (!mainLandmark.hasAttribute("tabindex")) {
            mainLandmark.setAttribute("tabindex", "-1");
          }
          mainLandmark.focus({ preventScroll: true });
        }
      }
    });
  }, [currentPage]);

  // Navigate handler from Header or links
  const handleNavigate = (page: PageKey, params: CatalogFilterParams = {}) => {
    page = serviceEntryPage(page, params.serviceId) as PageKey;
    const redirect = navigationRedirect(page);
    if (redirect) {
      showNavigationRestriction(page, redirect);
      if (redirect !== "home") {
        setPreviousPage(currentPage);
        setCurrentPage(redirect);
        window.history.pushState(null, "", buildTargetUrl(redirect));
      }
      return;
    }
    // Visiting the guest landing is an explicit choice -> one-shot override
    // for the signed-in "default to catalog" redirect.
    if (page === "home" && getAccessToken() && typeof window !== "undefined") {
      window.sessionStorage.setItem(HOME_INTENT_KEY, "1");
    }
    setPreviousPage(currentPage);
    setCurrentPage(page);
    if (page === "catalog") {
      setCatalogFilters({
        category: params.category || "ALL",
        executionType: params.executionType || "ALL",
        query: params.query || "",
      });
    }
    if (page === "finance") {
      const t = params.tab;
      if (t === "wallet" || t === "deposit" || t === "payout") setFinanceTab(t);
    }
    if (page === "provider-profile") setSelectedProviderId(params.providerId || "");
    if (page === "client-profile") setSelectedClientUserId(params.userId || "");
    if (page === "job-list") setJobListQuery(params.query || "");
    if (page === "job-detail" && params.jobId) setSelectedJobId(params.jobId);
    if (page === "notification-detail") setReference(params);
    if (page === "submit-proposal" && params.jobId) setSelectedJobId(params.jobId);
    if (page === "proposal-review" && params.jobId) setSelectedJobId(params.jobId);
    setSelectedOrderId(previous => selectOrderId(page, params, previous));
    if (page === "order-payment") {
      setSelectedOrderId(params.orderId || "");
      setSelectedPaymentId(params.paymentId || "");
      setPaymentResult("");
    }
    if (page === "detail" && params.serviceId) setSelectedServiceId(params.serviceId);
    if (page === "messages") {
      setChatTarget(params.chat ?? null);
      setChatNonce(n => n + 1);
    }

    // Synchronize browser history (pushState)
    if (typeof window !== "undefined") {
      const targetUrl = buildTargetUrl(page, params);
      if (targetUrl) {
        window.history.pushState({ page, params }, "", targetUrl);
      }
    }

    if (params.section) {
      if (typeof window !== "undefined") {
        window.location.hash = params.section;
      }
      setTimeout(() => {
        const el = document.getElementById(params.section!);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 350);
    } else {
      scrollToTopInstant();
    }
  };

  const trackTopUp = (topUpId?: string) => {
    const url = new URL(window.location.href);
    if (topUpId) url.searchParams.set("topUpId", topUpId);
    else url.searchParams.delete("topUpId");
    window.history.replaceState(window.history.state, "", url);
  };

  // Smooth scroll to hash anchor on home page load if present
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash && currentPage === "home") {
      const id = window.location.hash.replace("#", "");
      const timer = setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [currentPage]);

  // Navigation event listener for programmatic / test triggering
  useEffect(() => {
    const onTestNav = (e: Event) => {
      const customEvent = e as CustomEvent<{ page: string; params?: CatalogFilterParams }>;
      if (customEvent.detail?.page) {
        handleNavigate(customEvent.detail.page as PageKey, customEvent.detail.params);
      }
    };
    window.addEventListener("workgo-navigate", onTestNav);
    return () => window.removeEventListener("workgo-navigate", onTestNav);
  });

  // Search from HeroBanner
  const handleHeroSearch = ({
    keyword,
    executionType,
  }: {
    keyword?: string;
    executionType?: string;
  }) => {
    handleNavigate("catalog", {
      category: "ALL",
      executionType: executionType || "ALL",
      query: keyword || "",
    });
    showToast(uiCopy('c333b9bfe6e', { p0: (keyword || uiCopy('cfc09ca98d4')) }));
  };

  // Select category from Home Category Grid
  const handleSelectCategory = (category: CategorySelection) => {
    handleNavigate("catalog", {
      category: category.slug,
      executionType: category.executionType || "ALL",
      query: "",
    });
    showToast(uiCopy('cf5a1a4ca9e', { p0: (category.name) }));
  };

  const handleSelectService = (service: ServiceSelection) => {
    handleNavigate("detail", { serviceId: service.serviceId });
  };

  const handleServiceSetupComplete = useCallback(() => {
    setServiceFormMode("create");
    setEditServiceId(null);
    setPreviousPage("service-setup");
    setCurrentPage("service-form");
    window.history.replaceState(null, "", buildTargetUrl("service-form"));
  }, []);

  const handleOpenCreateForm = () => {
    setServiceFormMode("create");
    setEditServiceId(null);
    handleNavigate("service-form");
  };

  const handleOpenEditForm = (serviceId: string) => {
    setServiceFormMode("edit");
    setEditServiceId(serviceId);
    handleNavigate("service-form", { serviceId });
  };

  const handleServiceFormSuccess = (savedService: SavedService, isEdit: boolean) => {
    showToast(
      isEdit
        ? uiCopy('c994e155827', { p0: (savedService.title) })
        : uiCopy('c51ff251f52', { p0: (savedService.title) })
    );
    handleNavigate("my-services");
  };

  return (
    <div className={`${styles.appRoot} ${styles.marketplaceScope}`}>
      {/* Global Scroll Enhancements: Progress bar, Back to Top & .reveal animations */}
      <ScrollEnhancements />
      {/* S4: offline banner — local data keeps working, user must know why */}
      {!isOnline && (
        <div className={styles.offlineBanner} role="status">
          <span>{uiCopy('caa6e572ee4')}</span>
        </div>
      )}
      {/* Toast queue (max 3, each auto-dismisses + manual close) */}
      {toasts.length > 0 && (
        <div className={styles.toastStack}>
          {toasts.map((t) => (
            <div key={t.id} className={styles.toastNotification} role="status">
              <Info size={18} className={styles.toastIcon} />
              <span>{t.message}</span>
              <button
                type="button"
                className={styles.toastClose}
                onClick={() => dismissToast(t.id)}
                aria-label={uiCopy('c8af6ba927e')}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Header (hidden on service-form for focused wizard view) */}
      {currentPage !== "service-form" && (
        <Header
          activePage={currentPage}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          onOpenAuth={(mode: "login" | "register") => setAuthModal(mode)}
        />
      )}

      {/* Main Content Router */}
      {currentPage === "home" && (
        <main className={styles.main}>
          {/* 1. Hero Banner with Central Search */}
          <HeroBanner onSearch={handleHeroSearch} />

          {/* 2. Trusted By enterprise logos */}
          <TrustedBy />

          {/* 3. Featured Categories Grid */}
          <FeaturedCategories onSelectCategory={handleSelectCategory} />

          {/* 4. Popular Services Carousel (mirror ignores onViewAll; navigation via select) */}
          <PopularServices onSelectService={handleSelectService} />

          {/* 5. Value Proposition (Escrow & Packages) */}
          <ValueProposition />

          {/* 6. How It Works (4 steps) */}
          <HowItWorks />

          {/* 7. Dual Call-to-Action */}
          <DualCTA onOpenAuth={(mode: "login" | "register") => setAuthModal(mode)} />
        </main>
      )}

      {currentPage === "catalog" && (
        /* Catalog Search Page */
        <CatalogSearchPage
          key={`${catalogFilters.category}-${catalogFilters.executionType}-${catalogFilters.query}`}
          initialCategory={catalogFilters.category}
          initialExecutionType={catalogFilters.executionType}
          initialSearchQuery={catalogFilters.query}
          onSelectService={handleSelectService}
          onGoHome={() => handleNavigate("home")}
          onBrowseJobs={(query: string) => handleNavigate("job-list", { query: query || undefined })}
        />
      )}

      {currentPage === "detail" && (
        /* Service Detail Page */
        <ServiceDetailPage
          key={selectedServiceId}
          serviceId={selectedServiceId}
          onGoBack={() => setCurrentPage(previousPage || "catalog")}
          onSelectCategory={handleSelectCategory}
          onGoHome={() => handleNavigate("home")}
          onShowToast={showToast}
          onContactSeller={(chat: ChatTarget) => handleNavigate("messages", { chat })}
          onRequireAuth={() => setAuthModal("login")}
          onOpenProvider={(providerId: string) => handleNavigate("provider-profile", { providerId })}
          onCheckout={(order: Record<string, unknown>) => {
            setCheckoutOrder(order);
            try { sessionStorage.setItem(checkoutStorageKey, JSON.stringify(order)); } catch { /* In-memory selection still works. */ }
            handleNavigate("checkout");
          }}
        />
      )}

      {currentPage === "checkout" && (
        /* Checkout: Order Snapshot and payment method */
        <CheckoutPage
          order={checkoutOrder}
          onGoBack={() => setCurrentPage("detail")}
          onShowToast={showToast}
          onViewOrders={(orderId?: string) => { try { sessionStorage.removeItem(checkoutStorageKey); } catch { /* unavailable */ } setCheckoutOrder(null); handleNavigate("orders", { orderId }); }}
          onOpenAddressBook={() => handleNavigate("address-book")}
          onOpenPayment={(p: CatalogFilterParams) => handleNavigate("order-payment", p)}
        />
      )}

      {currentPage === "order-payment" && (
        /* Pay a PENDING_PAYMENT order / follow a payment back from the gateway */
        <OrderPaymentPage
          orderId={selectedOrderId}
          paymentId={selectedPaymentId}
          gatewayResult={paymentResult}
          topUpId={parseUrlParams().params.topUpId}
          onTrackTopUp={trackTopUp}
          onOpenPayment={(p: CatalogFilterParams) => handleNavigate("order-payment", p)}
          onViewOrders={(orderId?: string) => handleNavigate("orders", { orderId: typeof orderId === "string" ? orderId : undefined })}
          onGoHome={() => handleNavigate("home")}
          onShowToast={showToast}
        />
      )}

      {currentPage === "orders" && (
        /* Client / Provider order dashboard */
        <OrderDashboardPage
          key={selectedOrderId || "list"}
          initialOrderId={selectedOrderId}
          onGoHome={() => handleNavigate("home")}
          onShowToast={showToast}
          onOpenChat={(chat: ChatTarget) => handleNavigate("messages", { chat })}
          onOpenPayment={(p: CatalogFilterParams) => handleNavigate("order-payment", p)}
          onOpenReview={(orderId: string) => handleNavigate('review-form', { orderId })}
          onOpenDispute={(orderId: string) => handleNavigate('dispute-center', { orderId })}
          onOpenClientProfile={(userId: string) => handleNavigate('client-profile', { userId })}
        />
      )}

      {currentPage === "my-services" && (
        /* Provider My Services Page */
        <MyServicesPage
          onSelectService={handleSelectService}
          onGoHome={() => handleNavigate("home")}
          onShowToast={showToast}
          onOpenCreateForm={handleOpenCreateForm}
          onOpenEditForm={handleOpenEditForm}
          onOpenAvailability={() => handleNavigate("availability")}
          onOpenProviderOnboarding={() => handleNavigate("provider-onboarding")}
          onOpenFinance={(debt: number) => handleNavigate('finance', { tab: 'deposit', amount: debt > 0 ? String(debt) : undefined })}
        />
      )}

      {currentPage === "availability" && (
        /* Provider weekly availability / booking slots */
        <AvailabilityPage
          onGoBack={() => handleNavigate("my-services")}
          onShowToast={showToast}
        />
      )}

      {currentPage === "service-setup" && <ServiceSetupPage
        onBack={() => handleNavigate("my-services")}
        onContinue={handleServiceSetupComplete}
        onLogin={() => handleNavigate("login")}
      />}

      {currentPage === "service-form" && (
        /* Provider Multi-step Service Form Wizard */
        <ServiceFormPage
          mode={serviceFormMode}
          // Mirror defaults serviceId=null so tsc narrows the prop; at runtime
          // it accepts a string (used in .find for edit prefill, as App.jsx does).
          serviceId={editServiceId as unknown as null}
          onCancel={() => {
            handleNavigate("my-services");
            window.scrollTo({ top: 0, left: 0, behavior: "auto" });
          }}
          onSaveSuccess={handleServiceFormSuccess}
          onShowToast={showToast}
        />
      )}

      {currentPage === "booking-slots" && (
        <BookingSlotsPage
          onNavigate={(page: string) => handleNavigate(page as PageKey)}
          onShowToast={showToast}
        />
      )}

      {currentPage === "verification-center" && (
        <VerificationCenterPage
          onNavigate={(page: string) => handleNavigate(page as PageKey)}
          onShowToast={showToast}
        />
      )}

      {currentPage === "admin-console" && (
        <AdminRedirect />
      )}

      {/* Secondary feature pages sit under the fixed header; this wrapper reserves its height. */}
      {SECONDARY_PAGE_KEYS.has(currentPage) && (
      <div className={styles.secondaryPage}>
      {(currentPage === "login" || currentPage === "register") && (
        <AuthSplitShell
          mode={currentPage}
          variant="page"
          onSwitch={() => handleNavigate(currentPage === "login" ? "register" : "login")}
        >
          {currentPage === "login" ? (
            <LoginPage onNavigate={handleNavigate} onShowToast={showToast} />
          ) : (
            <RegisterPage onNavigate={handleNavigate} onShowToast={showToast} />
          )}
        </AuthSplitShell>
      )}

      {currentPage === "profile-settings" && (
        <ProfileSettingsPage onNavigate={handleNavigate} onShowToast={showToast} />
      )}

      {currentPage === "address-book" && (
        <AddressBookPage onNavigate={handleNavigate} onShowToast={showToast} />
      )}

      {currentPage === "provider-onboarding" && (
        <ProviderOnboardingPage onNavigate={handleNavigate} onShowToast={showToast} />
      )}

      {currentPage === "provider-profile" && (
        <ProviderProfilePage
          key={selectedProviderId || 'own'}
          onNavigate={handleNavigate}
          onShowToast={showToast}
          providerId={selectedProviderId || undefined}
        />
      )}

      {currentPage === "client-profile" && selectedClientUserId && (
        <ClientPublicProfilePage userId={selectedClientUserId} onNavigate={handleNavigate} onShowToast={showToast} />
      )}

      {currentPage === "job-list" && (
        <JobListPage onNavigate={handleNavigate} query={jobListQuery} onQueryChange={query => {
          setJobListQuery(query);
          window.history.replaceState(window.history.state, "", buildTargetUrl("job-list", { query }));
        }} />
      )}

      {currentPage === "job-detail" && (
        <JobDetailPage jobId={selectedJobId} onNavigate={handleNavigate} />
      )}
      {currentPage === "notifications" && <NotificationsCenterPage />}
      {currentPage === "password-reset" && <EmailChallengePage onNavigate={handleNavigate} />}
      {currentPage === "google-callback" && <GoogleCallbackPage onNavigate={handleNavigate} />}
      {currentPage === "email-verification" && <EmailChallengePage verifyEmail onNavigate={handleNavigate} />}
      {currentPage === "saved-services" && <SavedServicesPage onOpen={(serviceId: string) => handleNavigate("detail", { serviceId })} onBrowse={() => handleNavigate("catalog")} />}

      {currentPage === "job-post" && (
        <JobPostPage onNavigate={handleNavigate} onShowToast={showToast} />
      )}

      {currentPage === "submit-proposal" && (
        <SubmitProposalPage
          onNavigate={handleNavigate}
          onShowToast={showToast}
          jobId={selectedJobId || undefined}
        />
      )}

      {currentPage === "proposal-review" && (
        <ProposalReviewPage
          onNavigate={handleNavigate}
          onShowToast={showToast}
          jobId={selectedJobId || undefined}
        />
      )}

      {currentPage === "payment-gateway" && (
        <PaymentGatewayPage
          key={typeof window !== "undefined" ? window.location.search : ""}
          onNavigate={handleNavigate}
          onShowToast={showToast}
          params={typeof window !== "undefined" ? parseUrlParams(window.location.search).params : undefined}
          onTrackTopUp={trackTopUp}
        />
      )}

      {currentPage === "wallet" && (
        <WalletPage onNavigate={handleNavigate} onShowToast={showToast} />
      )}

      {currentPage === "payout-settings" && (
        <PayoutSettingsPage onNavigate={handleNavigate} onShowToast={showToast} />
      )}

      {currentPage === "finance" && (
        <FinancePage
          activeTab={financeTab}
          onOpenTab={setFinanceTab}
          onNavigate={handleNavigate}
          onShowToast={showToast}
          topUpId={parseUrlParams().params.topUpId}
          amount={parseUrlParams().params.amount != null ? String(parseUrlParams().params.amount) : undefined}
          onTrackTopUp={trackTopUp}
        />
      )}
      {currentPage === "notification-detail" && <NotificationDetailPage
        key={`${reference.referenceType}|${reference.referenceId}`}
        referenceType={reference.referenceType ?? ''} referenceId={reference.referenceId ?? ''} onNavigate={handleNavigate} />}

      {currentPage === "review-form" && (
        <ReviewFormPage
          onNavigate={handleNavigate}
          onShowToast={showToast}
          orderId={selectedOrderId || undefined}
        />
      )}

      {currentPage === "dispute-center" && (
        <DisputeCenterPage onNavigate={handleNavigate} onShowToast={showToast} orderId={selectedOrderId || undefined} />
      )}

      {isPublicInfoPageKey(currentPage) && (
        <PublicInfoPage
          pageKey={currentPage}
          onNavigate={handleNavigate}
          onShowToast={showToast}
        />
      )}

      {currentPage === "messages" && (
        <MessagesPage
          key={chatNonce}
          onNavigate={handleNavigate}
          onShowToast={showToast}
          chatTarget={chatTarget}
        />
      )}
      </div>
      )}

      {/* Fallback for unknown page keys */}
      {!KNOWN_PAGE_KEYS.has(currentPage) && (
        <div className={styles.secondaryPage}>
          <NotFoundPage requestedKey={currentPage} onNavigate={handleNavigate} />
        </div>
      )}

      {/* Footer (hidden on service-form wizard for clean focus) */}
      {/* Messages is a full-height app view, so it drops the footer too. */}
      {currentPage !== "service-form" && currentPage !== "messages" && <Footer onNavigate={handleNavigate} />}

      {/* Authentication Modal */}
      {authModal && (
        <AuthModal
          initialMode={authModal}
          onClose={() => setAuthModal(null)}
          onLoginSuccess={() => {
            // After a header-modal sign-in the default view is the catalog.
            setAuthModal(null);
            handleNavigate("catalog");
          }}
        />
      )}
    </div>
  );
}
