import { NextRequest, NextResponse } from "next/server";
import {
  API_V1_BASE,
  REFRESH_COOKIE,
  applySessionCookies,
  clearSessionCookies,
  safeParseJson,
  stripTokensFromSessionPayload,
} from "@/lib/api/bff";

export async function POST(req: NextRequest) {
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    const res = NextResponse.json(
      { error: "No refresh session", code: "NO_REFRESH_TOKEN" },
      { status: 401 }
    );
    clearSessionCookies(res);
    return res;
  }
  try {
    const upstream = await fetch(`${API_V1_BASE}/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: `${REFRESH_COOKIE}=${refreshToken}`,
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    const data = await safeParseJson(upstream);
    if (!upstream.ok) {
      const res = NextResponse.json(data, { status: upstream.status });
      clearSessionCookies(res);
      return res;
    }
    const res = NextResponse.json(stripTokensFromSessionPayload(data), {
      status: 200,
    });
    applySessionCookies(res, {
      access_token: data.access_token as string | undefined,
      refresh_token: data.refresh_token as string | undefined,
      expires_in: data.expires_in as number | undefined,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Backend service unavailable", code: "UPSTREAM_UNAVAILABLE" },
      { status: 503 }
    );
  }
}
