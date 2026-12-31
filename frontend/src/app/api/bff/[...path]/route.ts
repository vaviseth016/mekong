import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  API_V1_BASE,
  MAX_BFF_BODY_BYTES,
  REFRESH_COOKIE,
  applySessionCookies,
  checkSameOriginMutation,
  clearSessionCookies,
  getForwardedIpHeaders,
  safeParseJson,
} from "@/lib/api/bff";

export const maxDuration = 60;

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  if (
    !path.length ||
    path.some((seg) => !seg || seg === "." || seg === "..")
  ) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Not found" } },
      { status: 404 }
    );
  }
  const joinedPath = path.map(encodeURIComponent).join("/");
  if (
    /^internal(?:\/|$)/i.test(joinedPath) ||
    /^telegram\/webhook(?:\/|$)/i.test(joinedPath)
  ) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Not found" } },
      { status: 404 }
    );
  }

  const csrfBlocked = checkSameOriginMutation(req);
  if (csrfBlocked) return csrfBlocked;

  // Preserve trailing slash for Django Ninja endpoints that require it
  const needsTrailingSlash =
    joinedPath === "listings" ||
    joinedPath === "categories" ||
    joinedPath === "locations" ||
    joinedPath === "me/listings" ||
    joinedPath === "me/favorites" ||
    joinedPath === "me/boosts" ||
    joinedPath === "me/saved-searches";
  const targetUrl = `${API_V1_BASE}/${joinedPath}${needsTrailingSlash ? "/" : ""}${req.nextUrl.search}`;

  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  const contentType = req.headers.get("content-type") || "";
  const isMultipart = contentType.toLowerCase().includes("multipart/form-data");
  const isBodyMethod = !["GET", "HEAD"].includes(req.method.toUpperCase());

  // Buffer request body so we can retry once if access token expires
  let rawBody: ArrayBuffer | null = null;
  if (isBodyMethod) {
    const contentLengthHeader = req.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredSize = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredSize) && declaredSize > MAX_BFF_BODY_BYTES) {
        return NextResponse.json(
          { error: { code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds 6 MB limit." } },
          { status: 413 }
        );
      }
    }
    rawBody = await req.arrayBuffer();
    if (rawBody.byteLength > MAX_BFF_BODY_BYTES) {
      return NextResponse.json(
        { error: { code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds 6 MB limit." } },
        { status: 413 }
      );
    }
  }

  const forwardedIpHeaders = getForwardedIpHeaders(req);

  const doFetch = (token?: string) => {
    const headers = new Headers();
    for (const [key, val] of Object.entries(forwardedIpHeaders)) {
      headers.set(key, val);
    }
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (isBodyMethod && contentType) {
      headers.set("Content-Type", contentType);
    }
    return fetch(targetUrl, {
      method: req.method,
      headers,
      body: isBodyMethod && rawBody ? (isMultipart ? rawBody : rawBody) : undefined,
      cache: "no-store",
    });
  };

  try {
    let upstream = await doFetch(accessToken);
    let refreshedTokens: {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    } | null = null;
    let shouldClearCookies = false;

    if (upstream.status === 401 && refreshToken) {
      const refreshRes = await fetch(`${API_V1_BASE}/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `${REFRESH_COOKIE}=${refreshToken}`,
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store",
      });
      if (refreshRes.ok) {
        const refreshData = await safeParseJson(refreshRes);
        const newAccess = refreshData.access_token as string | undefined;
        if (newAccess) {
          refreshedTokens = {
            access_token: newAccess,
            refresh_token: refreshData.refresh_token as string | undefined,
            expires_in: refreshData.expires_in as number | undefined,
          };
          upstream = await doFetch(newAccess);
        }
      } else {
        shouldClearCookies = true;
      }
    }

    const upstreamContentType = (
      upstream.headers.get("content-type") || ""
    ).toLowerCase();

    if (upstream.ok && upstreamContentType.startsWith("image/")) {
      const imageBytes = await upstream.arrayBuffer();
      const res = new NextResponse(imageBytes, {
        status: upstream.status,
        headers: {
          "Content-Type": upstreamContentType,
          "Cache-Control": "private, max-age=60",
        },
      });
      if (refreshedTokens) {
        applySessionCookies(res, refreshedTokens);
      }
      return res;
    }

    const data = await safeParseJson(upstream);
    const res = NextResponse.json(data, { status: upstream.status });
    if (refreshedTokens) {
      applySessionCookies(res, refreshedTokens);
    } else if (shouldClearCookies) {
      clearSessionCookies(res);
    }
    return res;
  } catch {
    return NextResponse.json(
      { error: "Backend service unavailable", code: "UPSTREAM_UNAVAILABLE" },
      { status: 503 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PATCH = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;
