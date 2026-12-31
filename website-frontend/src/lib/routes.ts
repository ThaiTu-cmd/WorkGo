// Bang route that cua marketplace: page key cu <-> duong dan moi. Dung chung cho shell, proxy va trang server.
// File nay khong import code client de proxy.ts dung duoc.

export const ROUTE_LOCALES = ["vi", "en"] as const;
export type RouteLocale = (typeof ROUTE_LOCALES)[number];

export const PUBLIC_PAGE_SLUGS = [
  "how-it-works",
  "escrow-protection",
  "refund-policy",
  "faq",
  "verification-standards",
  "package-rules",
  "about",
  "terms",
  "privacy",
  "contact",
] as const;

const REMOVED_PUBLIC_SLUGS = new Set(["careers", "community"]);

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
  paymentId?: string;
  serviceId?: string;
  section?: string;
  tab?: string;
  amount?: string | number;
  topUpId?: string;
  chat?: {
    conversationId?: string;
    contextType?: string;
    contextId?: string;
    participantId?: string;
    providerId?: string;
    participantName?: string;
    participantRole?: string;
  };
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
  | "register-verification"
  | "login"
  | "profile-settings"
  | "security-settings"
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
  | "messages"
  | "community"
  | "careers"
  | (typeof PUBLIC_PAGE_SLUGS)[number];

export type RouteParams = {
  category?: string;
  executionType?: string;
  query?: string;
  serviceId?: string;
  jobId?: string;
  providerId?: string;
  userId?: string;
  orderId?: string;
  paymentId?: string;
  amount?: string | number;
  topUpId?: string;
  referenceType?: string;
  referenceId?: string;
  tab?: string;
  section?: string;
};

export type RouteMatch = { page: string; params: RouteParams };

const FINANCE_ALIASES: Record<string, string> = {
  wallet: "wallet",
  "payment-gateway": "deposit",
  "payout-settings": "payout",
};

const STATIC_PATHS: Record<string, string> = {
  home: "/",
  "saved-services": "/saved",
  "my-services": "/provider/services",
  "service-setup": "/provider/services/new",
  availability: "/provider/availability",
  "booking-slots": "/provider/slots",
  "provider-onboarding": "/provider/onboarding",
  "job-post": "/jobs/new",
  messages: "/inbox",
  notifications: "/notifications",
  "profile-settings": "/settings",
  "security-settings": "/settings/security",
  "address-book": "/settings/addresses",
  "verification-center": "/settings/verification",
  login: "/login",
  register: "/register",
  "register-verification": "/register/verify",
  "email-verification": "/verify-email",
  "password-reset": "/reset-password",
  "google-callback": "/auth/google/callback",
  "admin-console": "/admin",
};

const PATH_TO_PAGE: Record<string, string> = Object.fromEntries(
  Object.entries(STATIC_PATHS).filter(([page]) => page !== "admin-console").map(([page, path]) => [path, page]),
);

const enc = encodeURIComponent;
const has = (v: unknown) => v !== undefined && v !== null && String(v) !== "";
const isAll = (v?: string) => !v || v === "ALL";

export function isRouteLocale(value: string | undefined): value is RouteLocale {
  return !!value && (ROUTE_LOCALES as readonly string[]).includes(value);
}

export function localeFromPath(pathname: string): RouteLocale {
  const first = pathname.split("/")[1];
  return isRouteLocale(first) ? first : "vi";
}

export function stripLocale(pathname: string): string {
  const parts = pathname.split("/");
  if (isRouteLocale(parts[1])) parts.splice(1, 1);
  const rest = parts.join("/").replace(/\/+$/, "");
  return rest.startsWith("/") ? rest : `/${rest}`;
}

// Vi, nap tien, rut tien deu nam trong trang Tai chinh.
export function normalizePage(page: string, params: RouteParams = {}): RouteMatch {
  if (REMOVED_PUBLIC_SLUGS.has(page)) return { page: "about", params };
  const tab = FINANCE_ALIASES[page];
  if (tab) return { page: "finance", params: { ...params, tab } };
  return { page, params };
}

export function pagePath(rawPage: string, rawParams: RouteParams = {}): string {
  const { page, params } = normalizePage(rawPage, rawParams);
  const q = new URLSearchParams();
  let path: string;

  switch (page) {
    case "catalog":
      path = "/services";
      if (!isAll(params.category)) q.set("category", params.category!);
      if (params.query) q.set("q", params.query);
      if (!isAll(params.executionType)) q.set("type", params.executionType!);
      break;
    case "detail":
      path = has(params.serviceId) ? `/services/${enc(params.serviceId!)}` : "/services";
      break;
    case "checkout":
      path = has(params.serviceId) ? `/checkout/${enc(params.serviceId!)}` : "/checkout";
      break;
    case "orders":
      path = has(params.orderId) ? `/orders/${enc(params.orderId!)}` : "/orders";
      break;
    case "order-payment":
      if (has(params.orderId)) path = `/orders/${enc(params.orderId!)}/pay`;
      else if (has(params.paymentId)) path = `/payments/${enc(params.paymentId!)}`;
      else path = "/orders";
      if (has(params.orderId) && has(params.paymentId)) q.set("paymentId", params.paymentId!);
      if (has(params.topUpId)) q.set("topUpId", params.topUpId!);
      break;
    case "review-form":
      path = has(params.orderId) ? `/orders/${enc(params.orderId!)}/review` : "/reviews";
      break;
    case "dispute-center":
      path = "/disputes";
      if (has(params.orderId)) q.set("orderId", params.orderId!);
      break;
    case "service-form":
      path = has(params.serviceId) ? `/provider/services/${enc(params.serviceId!)}/edit` : "/provider/services/new";
      break;
    case "provider-profile":
      path = has(params.providerId) ? `/providers/${enc(params.providerId!)}` : "/provider/profile";
      break;
    case "client-profile":
      path = has(params.userId) ? `/users/${enc(params.userId!)}` : "/settings";
      break;
    case "job-list":
      path = "/jobs";
      if (params.query) q.set("q", params.query);
      break;
    case "job-detail":
      path = has(params.jobId) ? `/jobs/${enc(params.jobId!)}` : "/jobs";
      break;
    case "submit-proposal":
      path = has(params.jobId) ? `/jobs/${enc(params.jobId!)}/apply` : "/proposals/new";
      break;
    case "proposal-review":
      path = has(params.jobId) ? `/jobs/${enc(params.jobId!)}/proposals` : "/proposals";
      break;
    case "notification-detail":
      path = has(params.referenceType) && has(params.referenceId)
        ? `/notifications/${enc(params.referenceType!)}/${enc(params.referenceId!)}`
        : "/notifications";
      break;
    case "finance":
      path = "/finance";
      if (params.tab && params.tab !== "wallet") q.set("tab", params.tab);
      if (has(params.amount)) q.set("amount", String(params.amount));
      if (has(params.topUpId)) q.set("topUpId", params.topUpId!);
      break;
    default:
      if ((PUBLIC_PAGE_SLUGS as readonly string[]).includes(page)) path = `/help/${page}`;
      else path = STATIC_PATHS[page] ?? "/";
  }

  const qs = q.toString();
  return `${path}${qs ? `?${qs}` : ""}${params.section ? `#${params.section}` : ""}`;
}

export function localizedPagePath(locale: string, page: string, params: RouteParams = {}): string {
  const path = pagePath(page, params);
  const prefix = `/${isRouteLocale(locale) ? locale : "vi"}`;
  if (path === "/") return prefix;
  return path.startsWith("/?") || path.startsWith("/#") ? `${prefix}${path.slice(1)}` : `${prefix}${path}`;
}

const dec = (v: string) => {
  try { return decodeURIComponent(v); } catch { return v; }
};

// pathname khong co locale. Tra null neu khong khop route nao.
export function matchPath(pathname: string, search: string | URLSearchParams = ""): RouteMatch | null {
  const sp = typeof search === "string" ? new URLSearchParams(search) : search;
  const get = (k: string) => sp.get(k) || undefined;
  const clean = pathname.replace(/\/+$/, "") || "/";
  const s = clean.split("/").filter(Boolean).map(dec);
  const m = (page: string, params: RouteParams = {}): RouteMatch => ({ page, params });

  const fixed = PATH_TO_PAGE[clean];
  if (fixed) return m(fixed);

  const [a, b, c, d] = s;
  const n = s.length;
  switch (a) {
    case "services":
      if (n === 1) return m("catalog", { category: get("category"), query: get("q"), executionType: get("type") });
      if (n === 2) return m("detail", { serviceId: b });
      break;
    case "checkout":
      if (n <= 2) return m("checkout", { serviceId: b });
      break;
    case "orders":
      if (n === 1) return m("orders");
      if (n === 2) return m("orders", { orderId: b });
      if (n === 3 && c === "pay") return m("order-payment", { orderId: b, paymentId: get("paymentId"), topUpId: get("topUpId") });
      if (n === 3 && c === "review") return m("review-form", { orderId: b });
      break;
    case "payments":
      if (n === 2) return m("order-payment", { paymentId: b, topUpId: get("topUpId") });
      break;
    case "reviews":
      if (n === 1) return m("review-form");
      break;
    case "disputes":
      if (n === 1) return m("dispute-center", { orderId: get("orderId") });
      break;
    case "provider":
      if (n === 2 && b === "profile") return m("provider-profile");
      if (n === 4 && b === "services" && d === "edit") return m("service-form", { serviceId: c });
      break;
    case "providers":
      if (n === 2) return m("provider-profile", { providerId: b });
      break;
    case "users":
      if (n === 2) return m("client-profile", { userId: b });
      break;
    case "jobs":
      if (n === 1) return m("job-list", { query: get("q") });
      if (n === 2) return m("job-detail", { jobId: b });
      if (n === 3 && c === "apply") return m("submit-proposal", { jobId: b });
      if (n === 3 && c === "proposals") return m("proposal-review", { jobId: b });
      break;
    case "proposals":
      if (n === 1) return m("proposal-review");
      if (n === 2 && b === "new") return m("submit-proposal");
      break;
    case "notifications":
      if (n === 3) return m("notification-detail", { referenceType: b, referenceId: c });
      break;
    case "finance":
      if (n === 1) return m("finance", { tab: get("tab") || "wallet", amount: get("amount"), topUpId: get("topUpId") });
      break;
    case "help":
      if (n === 2 && (PUBLIC_PAGE_SLUGS as readonly string[]).includes(b)) return m(b);
      break;
  }
  return null;
}

// Ten tham so cua shell ?page= cu.
const LEGACY_KEYS = [
  "page", "category", "executionType", "query", "serviceId", "jobId", "providerId", "userId", "orderId",
  "paymentId", "amount", "topUpId", "referenceType", "referenceId", "tab",
];

// Doi URL kieu /vi?page=detail&serviceId=1 sang /vi/services/1; giu lai tham so la (vd code, state cua Google).
export function legacyRedirectPath(locale: string, search: URLSearchParams, hash = ""): string | null {
  const page = search.get("page");
  if (!page) return null;
  const params: RouteParams = {};
  for (const key of LEGACY_KEYS) {
    const value = search.get(key);
    if (key !== "page" && value) (params as Record<string, string>)[key] = value;
  }
  const target = new URL(localizedPagePath(locale, page, params), "http://x");
  search.forEach((value, key) => {
    if (!LEGACY_KEYS.includes(key) && !target.searchParams.has(key)) target.searchParams.append(key, value);
  });
  return `${target.pathname}${target.search}${hash}`;
}

// ===== Quyen vao trang =====
// public: ai cung xem duoc · auth: can dang nhap · provider: can vai tro PROVIDER · guest: chi khi chua dang nhap
export type RouteAccess = "public" | "auth" | "provider" | "guest";

const AUTH_PAGES = new Set([
  "checkout", "orders", "order-payment", "review-form", "dispute-center",
  "messages", "notifications", "notification-detail", "saved-services",
  "finance", "profile-settings", "security-settings", "address-book", "verification-center",
  "provider-onboarding", "my-services", "service-setup",
  "job-post", "submit-proposal", "proposal-review",
]);
const PROVIDER_PAGES = new Set(["service-form", "availability", "booking-slots"]);
const GUEST_PAGES = new Set(["login", "register"]);

export function routeAccess(rawPage: string, rawParams: RouteParams = {}): RouteAccess {
  const { page, params } = normalizePage(rawPage, rawParams);
  if (GUEST_PAGES.has(page)) return "guest";
  if (PROVIDER_PAGES.has(page)) return "provider";
  if (page === "provider-profile") return params.providerId ? "public" : "auth";
  return AUTH_PAGES.has(page) ? "auth" : "public";
}

export type RouteSession = { signedIn: boolean; isProvider: boolean };
export type RouteVerdict = { allow: true } | { allow: false; reason: "login" | "provider" | "signedIn" };

export function checkRouteAccess(page: string, params: RouteParams, session: RouteSession): RouteVerdict {
  const access = routeAccess(page, params);
  if (access === "guest") return session.signedIn ? { allow: false, reason: "signedIn" } : { allow: true };
  if (access === "public") return { allow: true };
  if (!session.signedIn) return { allow: false, reason: "login" };
  if (access === "provider" && !session.isProvider) return { allow: false, reason: "provider" };
  return { allow: true };
}

// ===== Trang da trung tu (Dot 2+) =====
// Cac trang nay co route rieng cua Next (app/[locale]/(shop)/...), khong con render trong MarketplaceShell:
// shell phai dieu huong toi chung bang router cua Next thay vi pushState.
const RENOVATED_PAGES = new Set<string>([
  "home", "catalog", "detail", "saved-services", "checkout", "order-payment", "orders", "review-form", "dispute-center",
  "my-services", "service-setup", "service-form", "availability", "booking-slots", "provider-onboarding", "provider-profile",
  "job-list", "job-detail", "job-post", "submit-proposal", "proposal-review", "messages", "notifications", "notification-detail",
  "login", "register", "register-verification", "password-reset", "email-verification", "google-callback",
  "finance", "profile-settings", "security-settings", "address-book", "verification-center", "client-profile",
  ...PUBLIC_PAGE_SLUGS,
]);

export function isRenovatedPage(rawPage: string, rawParams: RouteParams = {}): boolean {
  const { page, params } = normalizePage(rawPage, rawParams);
  if (!RENOVATED_PAGES.has(page)) return false;
  if (page === "order-payment") return has(params.orderId) || has(params.paymentId);
  return true;
}
