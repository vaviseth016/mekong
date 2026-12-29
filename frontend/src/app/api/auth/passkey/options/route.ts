import { NextRequest, NextResponse } from "next/server";
import { API_V1_BASE, safeParseJson } from "@/lib/api/bff";

export async function POST(req: NextRequest) {
  const body = await req.text();
  try {
    const upstream = await fetch(`${API_V1_BASE}/auth/passkey/login/options`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
