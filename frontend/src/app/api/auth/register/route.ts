import { NextRequest, NextResponse } from "next/server";
import {
  API_V1_BASE,
  checkSameOriginMutation,
  getForwardedIpHeaders,
  safeParseJson,
} from "@/lib/api/bff";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const csrfBlocked = checkSameOriginMutation(req);
  if (csrfBlocked) return csrfBlocked;
  const body = await req.text();
  try {
    const upstream = await fetch(`${API_V1_BASE}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getForwardedIpHeaders(req),
      },
      body: body || "{}",
      cache: "no-store",
    });
    const data = await safeParseJson(upstream);
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { error: "Backend service unavailable", code: "UPSTREAM_UNAVAILABLE" },
      { status: 503 }
    );
  }
}
