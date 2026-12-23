/**
 * Next.js request proxy.
 *
 * Responsibilities:
 *   1. Refresh the Supabase auth session cookies on every request so the
 *      server always sees a valid JWT (via `updateSession()`).
 *   2. Enforce the public / protected / auth-only route model declared in
 *      `src/features/auth/routes.ts` and SAD §1.6.
 *
 * This file intentionally contains zero business logic. Per-feature
 * entitlement checks (e.g. "user is on Pro plan") happen inside route
 * handlers via `src/features/subscription/server.ts::requireFeature()`.
 */

import { NextResponse, type NextRequest } from "next/server";
import { afterAuth, productChoice } from "@/features/products/destination";
import { updateSession } from "@/lib/supabase/middleware";
import {
  AUTH_DEFAULT_REDIRECT,
  buildLoginRedirect,
  isAuthOnlyPath,
  isProtectedPath,
} from "@/features/auth/routes";

/**
 * Generate a request ID from 16 random bytes.
 */
function newRequestId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** Canonical public host. All production traffic is forced onto this. */
const CANONICAL_HOST = "stackivo.me";

export async function proxy(request: NextRequest) {
  // --- Canonical-host gate (close the Cloudflare bypass) ------------------
  // Our origin is also reachable at *.vercel.app, which is NOT proxied
  // through Cloudflare. Left open, that domain is an un-edged backdoor to
  // the whole app (login, signup, every API) past the WAF / Bot Fight Mode.
  // In production we redirect any non-canonical host back to stackivo.me —
  // EXCEPT /api/cron/*, which GitHub Actions deliberately hits on the
  // vercel.app origin to bypass Bot Fight Mode (those routes are gated by
  // the CRON_SECRET bearer). Preview deployments (VERCEL_ENV=preview) are
  // skipped so QA on branch URLs keeps working; previews are already
  // Vercel-auth protected.
  const host = (request.headers.get("host") ?? "").toLowerCase();
  if (
    process.env.VERCEL_ENV === "production" &&
    host !== CANONICAL_HOST &&
    host.endsWith(".vercel.app") &&
    !request.nextUrl.pathname.startsWith("/api/cron/")
  ) {
    const canonical = request.nextUrl.clone();
    canonical.protocol = "https:";
    canonical.host = CANONICAL_HOST;
    canonical.port = "";
    return NextResponse.redirect(canonical, 308);
  }

  const pathname = request.nextUrl.pathname;

  // --- Organization switch route: /org/switch/:orgId -------------------------
  // Allows client-side org switcher to set cookie via the request proxy
  const orgSwitchMatch = pathname.match(/^\/org\/switch\/([a-f0-9-]{36})$/);
  if (orgSwitchMatch) {
    const orgId = orgSwitchMatch[1];
    const response = NextResponse.redirect(new URL("/dashboard", request.url));
    response.cookies.set("stackivo_current_org_id", orgId, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  }

  // Every request gets a correlation id. Honour an incoming value so
  // upstream load balancers / tests can force a known id.
  const requestId = request.headers.get("x-request-id") ?? newRequestId();
  // Make it visible to the downstream server-rendered page + route
  // handlers via `headers()`.
  request.headers.set("x-request-id", requestId);
  // Forward the pathname on the incoming request headers too. Server
  // components read request headers, not response headers, so setting this
  // before `updateSession()` is what lets requireAdmin() exempt /admin/mfa.
  request.headers.set("x-pathname", pathname);
  // Drop caller-supplied values. Never copy arbitrary search parameters
  // (including Next's internal query keys) into the onboarding return path.
  request.headers.delete("x-invoice-client");
  if (pathname === "/dashboard/invoices/new") {
    const ids = request.nextUrl.searchParams.getAll("client");
    if (ids.length === 1 && /^[0-9a-f-]{36}$/i.test(ids[0]))
      request.headers.set("x-invoice-client", ids[0]);
  }

  const { response, user } = await updateSession(request);
  // A redirect replaces the response Supabase used to rotate session cookies.
  // Preserve those updates for the next request.
  const redirectWithSession = (destination: URL | typeof request.nextUrl) => {
    const redirect = NextResponse.redirect(destination);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };
  // And on the outgoing response so the browser / ops tooling can
  // read it back.
  response.headers.set("x-request-id", requestId);

  // Forward the pathname so server components (e.g. requireAdmin) can
  // detect the current route without relying on x-invoke-path, which
  // is not reliably set on Vercel's Edge runtime.
  response.headers.set("x-pathname", pathname);

  // Permissions-Policy — single source of truth (kept out of next.config so
  // there's never a conflicting duplicate header). Camera + mic are blocked
  // everywhere: video calls happen over external Google Meet links, so no
  // page needs getUserMedia and no cross-origin video iframe is embedded.
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  );
  const isClientPortalUser =
    user?.user_metadata &&
    (user.user_metadata as { auth_context?: unknown }).auth_context === "client_portal";

  if (user && isClientPortalUser && isProtectedPath(pathname)) {
    const portalUrl = request.nextUrl.clone();
    portalUrl.pathname = "/portal";
    portalUrl.search = "";
    return redirectWithSession(portalUrl);
  }

  // 0. /admin/* requires an authenticated admin. Authenticated non-admins
  //    are rewritten to /404 to make the surface indistinguishable from
  //    a missing page. Unauthenticated users fall through to the standard
  //    `protected → /login` redirect below.
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminPath) {
    if (user) {
      const role = (user.app_metadata as { role?: unknown } | null)?.role;
      const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase().trim();
      const isAdmin = role === "admin" || (!!adminEmail && user.email?.toLowerCase() === adminEmail);
      if (!isAdmin) {
        const notFoundUrl = request.nextUrl.clone();
        notFoundUrl.pathname = "/404";
        notFoundUrl.search = "";
        return NextResponse.rewrite(notFoundUrl);
      }
    }
    // else: unauthenticated → handled by the `isProtectedPath` branch below.

    // Stricter Content-Security-Policy for the admin surface. The
    // customer-facing app uses a permissive CSP because it embeds
    // Razorpay checkout, PostHog autocapture, etc. The admin app has
    // no third-party iframes outside the optional PostHog dashboards
    // (which themselves render in iframes with their own CSP).
    //
    // This header is APPENDED to the response so any global headers
    // set via next.config remain in place except for CSP, which we
    // overwrite. `'unsafe-inline'` on script-src is required by
    // Next.js's chunk bootstrap — Next handles its own nonce policy
    // in production builds, but without a nonce passthrough we keep
    // it permissive and rely on `script-src 'self'` to block external
    // origins.
    response.headers.set(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https://api.qrserver.com",
        "font-src 'self' data:",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.posthog.com https://*.ingest.sentry.io",
        // Allow PostHog dashboard / feature-flag iframes (settings-
        // controlled URLs). Wildcard the PostHog cloud hosts; the
        // admin chose them deliberately.
        "frame-src 'self' https://app.posthog.com https://eu.posthog.com https://us.posthog.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join("; "),
    );
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Referrer-Policy", "no-referrer");
  }

  // 1. Unauthenticated user hitting a protected route → /login?next=<path>
  if (!user && isProtectedPath(pathname)) {
    const requested = pathname + request.nextUrl.search;
    const redirectPath = buildLoginRedirect(productChoice(requested)?.href ?? requested);
    return redirectWithSession(new URL(redirectPath, request.url));
  }

  // 2. Authenticated user hitting an auth-only page → straight to dashboard
  //    (or /admin when the user has the admin role and no explicit `next`).
  if (user && isAuthOnlyPath(pathname)) {
    const dashUrl = request.nextUrl.clone();
    const next = request.nextUrl.searchParams.get("next");
    const role = (user.app_metadata as { role?: unknown } | null)?.role;
    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase().trim();
    const isAdmin = role === "admin" || (!!adminEmail && user.email?.toLowerCase() === adminEmail);
    const defaultFor = isClientPortalUser ? "/portal" : isAdmin ? "/admin" : AUTH_DEFAULT_REDIRECT;
    const choice = productChoice(next);
    if (!isClientPortalUser && choice) {
      return redirectWithSession(new URL(afterAuth(choice.href), request.url));
    }
    const target =
      !isClientPortalUser &&
      next &&
      next.startsWith("/") &&
      !next.startsWith("//") &&
      !next.includes("\\")
        ? new URL(next, request.url)
        : null;
    if (target && target.origin === new URL(request.url).origin && !isAuthOnlyPath(target.pathname)) {
      return redirectWithSession(target);
    }
    dashUrl.pathname = defaultFor;
    dashUrl.search = "";
    return redirectWithSession(dashUrl);
  }

  // 3. Admin landing on /dashboard root → bounce to /admin. Sub-paths still
  //    work so admins can drop into the freelancer surface if they want.
  if (user && (pathname === "/dashboard" || pathname === "/dashboard/")) {
    const role = (user.app_metadata as { role?: unknown } | null)?.role;
    const adminEmail2 = process.env.ADMIN_EMAIL?.toLowerCase().trim();
    const isAdminUser =
      role === "admin" || (!!adminEmail2 && user.email?.toLowerCase() === adminEmail2);
    if (isAdminUser) {
      const adminUrl = request.nextUrl.clone();
      adminUrl.pathname = "/admin";
      adminUrl.search = "";
      return redirectWithSession(adminUrl);
    }
  }

  return response;
}

/**
 * Run on every app route EXCEPT static assets and the Next internals.
 * Everything in `/auth/callback` MUST pass through this middleware so the
 * session cookie gets written before the route handler runs.
 */
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     *   - /_next/static (build assets)
     *   - /_next/image  (image optimisation)
     *   - /favicon.ico, /robots.txt, /sitemap.xml
     *   - any path ending in a file extension (e.g. .png, .svg)
     */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)",
  ],
};
