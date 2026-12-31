import { NextRequest, NextResponse } from "next/server";
import {
  API_V1_BASE,
  applySessionCookies,
  checkSameOriginMutation,
  getForwardedIpHeaders,
  safeParseJson,
  stripTokensFromSessionPayload,
} from "@/lib/api/bff";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const csrfBlocked = checkSameOriginMutation(req);
  if (csrfBlocked) return csrfBlocked;
  const body = await req.text();
  try {
    const upstream = await fetch(`${API_V1_BASE}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getForwardedIpHeaders(req),
      },
      body: body || "{}",
      cache: "no-store",
    });
    const data = await safeParseJson(upstream);
    if (!upstream.ok) {
      return NextResponse.json(data, { status: upstream.status });
    }
    const res = NextResponse.json(stripTokensFromSessionPayload(data), {
      status: upstream.status,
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
