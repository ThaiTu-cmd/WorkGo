import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { isRouteLocale, legacyRedirectPath } from "./lib/routes";

const handleI18nRouting = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Exclude API and static files
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  // Link cu kieu /vi?page=detail&serviceId=1 chuyen sang route that /vi/services/1.
  const segments = pathname.split("/").filter(Boolean);
  if (request.nextUrl.searchParams.has("page") && segments.length === 1 && isRouteLocale(segments[0])) {
    const target = legacyRedirectPath(segments[0], request.nextUrl.searchParams);
    if (target) return NextResponse.redirect(new URL(target, request.url), 307);
  }

  return handleI18nRouting(request);
}

export const config = {
  matcher: [
    "/",
    "/(vi|en)/:path*",
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
