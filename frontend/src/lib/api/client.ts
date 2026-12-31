import type { ApiErrorPayload, NestedApiError, PrivateUser } from "./types";

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    details?: unknown
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function isNestedError(value: unknown): value is NestedApiError {
  return typeof value === "object" && value !== null;
}

function formatErrorDetails(details: unknown): string | null {
  if (Array.isArray(details) && details.length > 0) {
    const strItems = details.filter(
      (item): item is string => typeof item === "string" && Boolean(item.trim())
    );
    if (strItems.length > 0) {
      return strItems.join(" ");
    }
    const objItem = details.find(
      (item): item is { msg?: string } =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { msg?: unknown }).msg === "string" &&
        Boolean((item as { msg: string }).msg.trim())
    );
    if (objItem?.msg) return objItem.msg;
  } else if (details && typeof details === "object") {
    const parts: string[] = [];
    for (const val of Object.values(details as Record<string, unknown>)) {
      if (typeof val === "string" && val.trim()) {
        parts.push(val.trim());
      } else if (Array.isArray(val)) {
        for (const item of val) {
          if (typeof item === "string" && item.trim()) parts.push(item.trim());
        }
      }
    }
    if (parts.length > 0) return parts.join(" ");
  }
  return null;
}

function extractErrorDetails(payload: ApiErrorPayload): unknown {
  if (isNestedError(payload.error) && payload.error.details !== undefined) {
    return payload.error.details;
  }
  if (Array.isArray(payload.detail)) {
    return payload.detail;
  }
  return undefined;
}

function extractErrorCode(payload: ApiErrorPayload, fallback: string): string {
  if (
    isNestedError(payload.error) &&
    typeof payload.error.code === "string" &&
    payload.error.code.trim()
  ) {
    return payload.error.code;
  }
  if (typeof payload.code === "string" && payload.code.trim()) {
    return payload.code;
  }
  return fallback;
}

function extractErrorMessage(payload: ApiErrorPayload, fallback: string): string {
  if (isNestedError(payload.error)) {
    const fromDetails = formatErrorDetails(payload.error.details);
    if (fromDetails) return fromDetails;
    if (typeof payload.error.message === "string" && payload.error.message.trim()) {
      return payload.error.message;
    }
  }
  if (typeof payload.error === "string" && payload.error.trim()) {
    return payload.error;
  }
  if (typeof payload.message === "string" && payload.message.trim()) {
    return payload.message;
  }
  if (typeof payload.detail === "string" && payload.detail.trim()) {
    return payload.detail;
  }
  if (Array.isArray(payload.detail) && payload.detail.length > 0) {
    const fromDetail = formatErrorDetails(payload.detail);
    if (fromDetail) return fromDetail;
  }
  return fallback;
}

const KM_ERROR_BY_CODE: Record<string, string> = {
  EMAIL_TAKEN: "អ៊ីមែលនេះត្រូវបានចុះឈ្មោះរួចហើយ។ សូមចូលគណនី ឬប្រើអ៊ីមែលផ្សេង។",
  INVALID_EMAIL: "អ៊ីមែលមិនត្រឹមត្រូវទេ។ សូមពិនិត្យម្តងទៀត។",
  INVALID_DISPLAY_NAME: "សូមបញ្ចូលឈ្មោះបង្ហាញឱ្យបានត្រឹមត្រូវ។",
  INVALID_PHONE:
    "លេខទូរស័ព្ទកម្ពុជាមិនត្រឹមត្រូវទេ។ ឧទាហរណ៍៖ 012345678 ឬ +85512345678។",
  INVALID_TELEGRAM:
    "ឈ្មោះ Telegram មិនត្រឹមត្រូវទេ។ ប្រើអក្សរឡាតាំង លេខ ឬ _ (5-32 តួអក្សរ ផ្តើមដោយអក្សរ)។",
  TOS_REQUIRED: "សូមគូសយល់ព្រមតាមលក្ខខណ្ឌប្រើប្រាស់ជាមុនសិន។",
  CAPTCHA_FAILED: "ការផ្ទៀងផ្ទាត់សុវត្ថិភាព (Captcha) បរាជ័យ។ សូមសាកល្បងម្តងទៀត។",
  IDENTIFIER_BLOCKED: "ព័ត៌មាននេះត្រូវបានហាមឃាត់មិនឱ្យប្រើប្រាស់ទេ។",
  INVALID_CREDENTIALS: "អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវទេ។",
  LOGIN_RATE_LIMITED: "អ្នកបានព្យាយាមចូលខុសច្រើនដង។ សូមរង់ចាំបន្តិចហើយសាកល្បងម្តងទៀត។",
  REGISTER_RATE_LIMITED: "អ្នកបានស្នើចុះឈ្មោះច្រើនដងពេក។ សូមរង់ចាំបន្តិចហើយសាកល្បងម្តងទៀត។",
  REPORT_RATE_LIMITED: "អ្នកបានផ្ញើរបាយការណ៍ច្រើនដងពេក។ សូមរង់ចាំបន្តិចហើយសាកល្បងម្តងទៀត។",
  CSRF_ORIGIN_MISMATCH: "សំណើត្រូវបានបដិសេធដោយមូលហេតុសុវត្ថិភាព។ សូមផ្ទុកទំព័រឡើងវិញហើយសាកល្បងម្តងទៀត។",
  PAYLOAD_TOO_LARGE: "ទំហំឯកសារឬទិន្នន័យធំពេក (អតិបរមា 6MB)។",
  ACCOUNT_SUSPENDED: "គណនីនេះត្រូវបានផ្អាកបណ្ដោះអាសន្ន។",
  IDENTITY_NOT_VERIFIED: "សូមផ្ទៀងផ្ទាត់អ៊ីមែល ឬ Telegram របស់អ្នកជាមុនសិន។",
  CONTACT_METHOD_REQUIRED:
    "សូមបន្ថែមលេខទូរស័ព្ទ ឬ Telegram ក្នុងគណនី និងបើកយ៉ាងតិចមួយ។",
  INVALID_VERIFY_TOKEN: "តំណផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ។",
  INVALID_RESET_TOKEN: "តំណប្តូរពាក្យសម្ងាត់មិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ។",
  UPSTREAM_UNAVAILABLE:
    "ម៉ាស៊ីនបម្រើកំពុងភ្ជាប់ឡើងវិញ។ សូមរង់ចាំប៉ុន្មានវិនាទី ហើយសាកល្បងម្តងទៀត។",
  CANNOT_CHAT_SELF: "អ្នកមិនអាចជជែកលើទំនិញផ្ទាល់ខ្លួនរបស់អ្នកបានទេ។",
  CONVERSATION_BLOCKED: "ការជជែកនេះត្រូវបានបិទ (Blocked) មិនអាចផ្ញើសារបានទេ។",
  CHAT_RATE_LIMITED: "អ្នកផ្ញើសារលឿនពេក។ សូមរង់ចាំបន្តិចហើយសាកល្បងម្តងទៀត។",
  COUNTERPARTY_INACTIVE: "គណនីភាគីម្ខាងទៀតមិនដំណើរការទៀតទេ។",
  EMPTY_MESSAGE: "សូមវាយសារជាមុនសិន។",
  LISTING_NOT_ACTIVE: "ទំនិញនេះមិនអាចចាប់ផ្តើមការជជែកថ្មីបានទៀតទេ។",
  PROHIBITED_CONTENT: "សារនេះមានពាក្យដែលត្រូវបានហាមឃាត់ មិនអាចផ្ញើបានទេ។",
  NOT_BLOCKER: "មានតែអ្នកដែលបានបិទការជជែកប៉ុណ្ណោះ ទើបអាចបើកឡើងវិញបាន។",
  AUDIO_TOO_LARGE: "សារជាសំឡេងមានទំហំធំពេក (អតិបរមា 512 KB / 30 វិនាទី)។",
  AUDIO_TOO_LONG: "សារជាសំឡេងអាចថតបានអតិបរមា 30 វិនាទីប៉ុណ្ណោះ។",
  INVALID_AUDIO: "ទម្រង់ឯកសារសំឡេងមិនត្រឹមត្រូវ ឬខ្លីពេកទេ។ សូមសាកល្បងថតម្តងទៀត។",
  INVALID_REACTION: "Emoji ប្រតិកម្មនេះមិនត្រូវបានគាំទ្រទេ។",
  MESSAGE_NOT_FOUND: "រកមិនឃើញសារនេះទេ។",
  CANNOT_FOLLOW_SELF: "អ្នកមិនអាចតាមដានគណនីផ្ទាល់ខ្លួនរបស់អ្នកបានទេ។",
  CANNOT_REVIEW_SELF: "អ្នកមិនអាចវាយតម្លៃគណនីផ្ទាល់ខ្លួនរបស់អ្នកបានទេ។",
  CHAT_REQUIRED_FOR_REVIEW:
    "ត្រូវមានការជជែកឆ្លើយឆ្លងគ្នាពិតលើទំនិញជាមុនសិន ទើបអាចវាយតម្លៃអ្នកលក់បាន។",
  REVIEW_NOT_ELIGIBLE: "មិនអាចវាយតម្លៃការសន្ទនានេះបានទេ។",
  REVIEW_ALREADY_EXISTS: "អ្នកបានវាយតម្លៃទំនិញនេះរួចហើយ។",
  REVIEW_RATE_LIMITED:
    "អ្នកបានវាយតម្លៃច្រើនដងពេកក្នុងថ្ងៃនេះ។ សូមសាកល្បងម្តងទៀតនៅថ្ងៃស្អែក។",
  INVALID_RATING: "សូមជ្រើសរើសផ្កាយចន្លោះពី 1 ដល់ 5។",
  INVALID_CURRENT_PASSWORD: "ពាក្យសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវទេ។",
  USERNAME_TAKEN: "ឈ្មោះតំណហាង (Shop Handle) នេះត្រូវបានគេប្រើរួចហើយ។ សូមជ្រើសរើសឈ្មោះផ្សេង។",
  INVALID_USERNAME:
    "ឈ្មោះតំណហាងមិនត្រឹមត្រូវទេ។ ប្រើអក្សរអង់គ្លេសតូច លេខ ឬ - _ (3-30 តួអក្សរ)។",
  CATEGORY_SLUG_TAKEN: "Slug ប្រភេទទំនិញនេះមានរួចហើយ។ សូមប្រើ slug ផ្សេង។",
  INVALID_CATEGORY_SLUG: "Slug ប្រភេទទំនិញត្រូវប្រើអក្សរអង់គ្លេសតូច លេខ និង - ប៉ុណ្ណោះ។",
  INVALID_CATEGORY_PARENT: "ប្រភេទមេ (Parent Category) មិនត្រឹមត្រូវទេ។",
  INVALID_CATEGORY_NAME: "សូមបញ្ចូលឈ្មោះប្រភេទទំនិញទាំងភាសាខ្មែរ និងអង់គ្លេស។",
  INVALID_DISCOUNT: "តម្លៃដើមត្រូវធំជាងតម្លៃលក់ និងបញ្ចុះចន្លោះ 5%–70%។",
  IMAGE_REQUIRED: "សូមបង្ហោះរូបភាពទំនិញយ៉ាងតិច ១ រូបជាមុនសិន។",
  ADMIN_REQUIRED: "ត្រូវការសិទ្ធិ Super Admin ដើម្បីអនុវត្តសកម្មភាពនេះ។",
  EMAIL_REQUIRED: "គណនីនេះមិនមានអ៊ីមែលទេ។",
  CANNOT_SUSPEND_SELF: "អ្នកមិនអាចផ្អាកគណនីផ្ទាល់ខ្លួនរបស់អ្នកបានទេ។",
  CANNOT_DEMOTE_SELF: "អ្នកមិនអាចដកសិទ្ធិ Admin ពីគណនីផ្ទាល់ខ្លួនបានទេ។",
};

function translatePasswordValidationKm(raw: string): string | null {
  const lower = raw.toLowerCase();
  const translated: string[] = [];
  if (lower.includes("too short")) {
    translated.push("ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច 8 តួអក្សរ។");
  }
  if (lower.includes("entirely numeric")) {
    translated.push("ពាក្យសម្ងាត់មិនអាចជាលេខសុទ្ធទេ (សូមបញ្ចូលអក្សរផង)។");
  }
  if (lower.includes("too common")) {
    translated.push("ពាក្យសម្ងាត់នេះងាយស្រួលទាយពេក សូមប្រើពាក្យសម្ងាត់រឹងមាំជាងនេះ។");
  }
  if (lower.includes("too similar")) {
    translated.push("ពាក្យសម្ងាត់មិនអាចស្រដៀងនឹងឈ្មោះ ឬអ៊ីមែលរបស់អ្នកពេកទេ។");
  }
  return translated.length > 0 ? translated.join(" ") : null;
}

export function localizeApiError(
  err: unknown,
  lang: "km" | "en",
  fallback: string
): string {
  if (!(err instanceof ApiClientError)) {
    return fallback;
  }
  if (lang === "km") {
    const mapped = KM_ERROR_BY_CODE[err.code];
    if (mapped) return mapped;
    if (err.code === "VALIDATION_ERROR") {
      const pwMsg = translatePasswordValidationKm(err.message);
      if (pwMsg) return pwMsg;
    }
  }
  return err.message || fallback;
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
      extractErrorCode(errPayload, "HTTP_ERROR"),
      extractErrorDetails(errPayload)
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
      extractErrorCode(errPayload, "AUTH_ERROR"),
      extractErrorDetails(errPayload)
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
