import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  API_V1_BASE,
  REFRESH_COOKIE,
  checkSameOriginMutation,
  clearSessionCookies,
} from "@/lib/api/bff";

export async function POST(req: NextRequest) {
  const csrfBlocked = checkSameOriginMutation(req);
  if (csrfBlocked) return csrfBlocked;
  const accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  try {
    if (accessToken) {
      await fetch(`${API_V1_BASE}/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          ...(refreshToken ? { Cookie: `${REFRESH_COOKIE}=${refreshToken}` } : {}),
        },
        cache: "no-store",
      });
    }
  } catch {
    // Always clear cookies even if backend is temporarily unreachable
  }
  const res = NextResponse.json({ logged_out: true }, { status: 200 });
  clearSessionCookies(res);
  return res;
}
