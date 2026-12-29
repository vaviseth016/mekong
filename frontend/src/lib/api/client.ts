import type { ApiErrorPayload, PrivateUser } from "./types";

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

function extractErrorMessage(payload: ApiErrorPayload, fallback: string): string {
  if (typeof payload.error === "string" && payload.error.trim()) {
    return payload.error;
  }
  if (typeof payload.detail === "string" && payload.detail.trim()) {
    return payload.detail;
  }
  if (Array.isArray(payload.detail) && payload.detail.length > 0) {
    const first = payload.detail[0];
    if (first?.msg) return first.msg;
  }
  return fallback;
}

// Refresh Singleton Lock — prevents parallel 401 calls from triggering
// false refresh-token reuse revocation across tabs/widgets.
let refreshInFlight: Promise<boolean> | null = null;

export async function refreshSessionOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function bffFetch<T>(
  path: string,
  init: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const normalized = path.replace(/^\/+/, "");
  const url = `/api/bff/${normalized}`;
  const isFormData =
    typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers = new Headers(init.headers);
  if (!isFormData && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: "same-origin",
  });

  if (res.status === 401 && retryOn401) {
    const refreshed = await refreshSessionOnce();
    if (refreshed) {
      return bffFetch<T>(path, init, false);
    }
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errPayload = data as unknown as ApiErrorPayload;
    throw new ApiClientError(
      extractErrorMessage(errPayload, `Request failed (${res.status})`),
      res.status,
      errPayload.code || "HTTP_ERROR"
    );
  }

  return data as unknown as T;
}

export async function authPost<T>(
  endpoint:
    | "login"
    | "telegram"
    | "logout"
    | "register"
    | "verify-email"
    | "resend-verification"
    | "forgot-password"
    | "reset-password",
  body: Record<string, unknown> = {}
): Promise<T> {
  const res = await fetch(`/api/auth/${endpoint}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) {
    const errPayload = data as unknown as ApiErrorPayload;
    throw new ApiClientError(
      extractErrorMessage(errPayload, `Request failed (${res.status})`),
      res.status,
      errPayload.code || "AUTH_ERROR"
    );
  }
  return data as unknown as T;
}

export async function getCurrentUserClient(): Promise<PrivateUser | null> {
  try {
    return await bffFetch<PrivateUser>("users/me", { method: "GET" }, true);
  } catch {
    return null;
  }
}
