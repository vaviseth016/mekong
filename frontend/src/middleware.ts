import { NextRequest, NextResponse } from "next/server";

const ACCESS_COOKIE = "mekong_access";
const REFRESH_COOKIE = "mekong_refresh";
const INTERNAL_API_ORIGIN = (
  process.env.INTERNAL_API_ORIGIN || "http://127.0.0.1:8000"
).replace(/\/$/, "");
const IS_PROD = process.env.NODE_ENV === "production";

function isJwtExpiredOrExpiring(token: string, skewSeconds = 15): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== "number") return true;
    return payload.exp <= Math.floor(Date.now() / 1000) + skewSeconds;
  } catch {
    return true;
  }
}

function adminNotFoundResponse(clearCookies = false): NextResponse {
  const res = new NextResponse("Not Found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
  if (clearCookies) {
    res.cookies.set(ACCESS_COOKIE, "", {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    res.cookies.set(REFRESH_COOKIE, "", {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
  return res;
}

function applySecurityHeaders(
  res: NextResponse,
  isPrivatePath: boolean,
  isTokenPath: boolean
): NextResponse {
  if (isPrivatePath) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  if (isTokenPath) {
    res.headers.set("Referrer-Policy", "no-referrer");
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const isTokenPath =
    pathname === "/verify-email" || pathname === "/reset-password";
  const isPrivatePath =
    pathname.startsWith("/me") ||
    pathname === "/messages" ||
    pathname.startsWith("/listings/") ||
    isAdminPath ||
    isTokenPath;

  const requestHeaders = new Headers(req.headers);
  // Defense-in-depth: never trust client-supplied internal header
  requestHeaders.delete("x-mekong-access");

  const access = req.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;

  if (isAdminPath && !access && !refresh) {
    return adminNotFoundResponse(false);
  }

  const isPrefetch =
    req.headers.get("next-router-prefetch") === "1" ||
    req.headers.get("purpose") === "prefetch";

  const needsRefresh =
    !isPrefetch &&
    Boolean(refresh) &&
    (!access || isJwtExpiredOrExpiring(access));

  if (needsRefresh && refresh) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const refreshRes = await fetch(`${INTERNAL_API_ORIGIN}/api/v1/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${REFRESH_COOKIE}=${refresh}`,
        },
        body: JSON.stringify({ refresh_token: refresh }),
        cache: "no-store",
        signal: controller.signal,
      });

      if (refreshRes.ok) {
        const data = (await refreshRes.json()) as {
          access_token?: string;
          refresh_token?: string;
          expires_in?: number;
        };
        if (data.access_token) {
          requestHeaders.set("x-mekong-access", data.access_token);
          const res = NextResponse.next({
            request: { headers: requestHeaders },
          });
          res.cookies.set(ACCESS_COOKIE, data.access_token, {
            httpOnly: true,
            secure: IS_PROD,
            sameSite: "lax",
            path: "/",
            maxAge:
              typeof data.expires_in === "number" ? data.expires_in : 900,
          });
          if (data.refresh_token) {
            res.cookies.set(REFRESH_COOKIE, data.refresh_token, {
              httpOnly: true,
              secure: IS_PROD,
              sameSite: "lax",
              path: "/",
              maxAge: 30 * 86400,
            });
          }
          return applySecurityHeaders(res, isPrivatePath, isTokenPath);
        }
      } else if (refreshRes.status === 401 || refreshRes.status === 403) {
        if (isAdminPath) {
          return adminNotFoundResponse(true);
        }
        const res = NextResponse.next({
          request: { headers: requestHeaders },
        });
        res.cookies.set(ACCESS_COOKIE, "", {
          httpOnly: true,
          secure: IS_PROD,
          sameSite: "lax",
          path: "/",
          maxAge: 0,
        });
        res.cookies.set(REFRESH_COOKIE, "", {
          httpOnly: true,
          secure: IS_PROD,
          sameSite: "lax",
          path: "/",
          maxAge: 0,
        });
        return applySecurityHeaders(res, isPrivatePath, isTokenPath);
      }
    } catch {
      // Timeout (e.g. Render Free cold start) or transient outage must not 504 SSR navigation
    } finally {
      clearTimeout(timer);
    }
  }

  return applySecurityHeaders(
    NextResponse.next({ request: { headers: requestHeaders } }),
    isPrivatePath,
    isTokenPath
  );
}

export const config = {
  matcher: [
    "/((?!api|_next|media|icons|manifest\\.json|sw\\.js|robots\\.txt|sitemap\\.xml|favicon\\.ico).*)",
  ],
};
