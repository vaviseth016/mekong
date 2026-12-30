import { NextRequest, NextResponse } from "next/server";

export const INTERNAL_API_ORIGIN = (
  process.env.INTERNAL_API_ORIGIN || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export const API_V1_BASE = `${INTERNAL_API_ORIGIN}/api/v1`;
export const ACCESS_COOKIE = "mekong_access";
export const REFRESH_COOKIE = "mekong_refresh";

const IS_PROD = process.env.NODE_ENV === "production";

export function getForwardedIpHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {};
  const cfIp = req.headers.get("cf-connecting-ip");
  const xff = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  if (cfIp) headers["CF-Connecting-IP"] = cfIp;
  if (xff) headers["X-Forwarded-For"] = xff;
  else if (realIp) headers["X-Forwarded-For"] = realIp;
  return headers;
}

export function applySessionCookies(
  res: NextResponse,
  session: {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  }
): void {
  if (session.access_token) {
    res.cookies.set(ACCESS_COOKIE, session.access_token, {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: "lax",
      path: "/",
      maxAge: typeof session.expires_in === "number" ? session.expires_in : 900,
    });
  }
  if (session.refresh_token) {
    res.cookies.set(REFRESH_COOKIE, session.refresh_token, {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 86400,
    });
  }
}

export function clearSessionCookies(res: NextResponse): void {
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

export function stripTokensFromSessionPayload(
  data: Record<string, unknown>
): Record<string, unknown> {
  const safe: Record<string, unknown> = { ...data };
  delete safe.access_token;
  delete safe.refresh_token;
  return safe;
}

export async function safeParseJson(
  upstream: Response
): Promise<Record<string, unknown>> {
  const text = await upstream.text();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : { data: parsed };
  } catch {
    return { error: text.slice(0, 300) };
  }
}
