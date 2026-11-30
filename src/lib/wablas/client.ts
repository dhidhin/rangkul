import { assertNoSensitiveLeakage } from "@/lib/wablas/redaction";

export const DEFAULT_WABLAS_API_URL = "https://wablas.com/api/v2/send-message";

export interface SendWablasMessageInput {
  phoneE164: string;
  message: string;
  token: string;
  secretKey: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface SendWablasMessageResult {
  ok: boolean;
  httpStatus: number;
  providerMessageId: string | null;
  errorMessage: string | null;
  sanitizedPayload: Record<string, unknown> | null;
}

export function normalizeWablasPhone(phoneE164: string): string {
  const trimmed = phoneE164.trim();
  if (!/^\+[1-9][0-9]{7,14}$/.test(trimmed)) {
    throw new Error("Format nomor WhatsApp penerima tidak valid (E.164).");
  }
  return trimmed.slice(1);
}

export function buildWablasAuthorizationHeader(
  token: string,
  secretKey: string,
): string {
  if (!token.trim() || !secretKey.trim()) {
    throw new Error("Kredensial Wablas (token & secret key) wajib diisi.");
  }
  return `${token.trim()}.${secretKey.trim()}`;
}

function sanitizeProviderResponse(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const safe: Record<string, unknown> = {};
  if (typeof obj.status === "boolean" || typeof obj.status === "string") {
    safe.status = obj.status;
  }
  if (typeof obj.message === "string") {
    safe.message = obj.message.slice(0, 200);
  }
  return safe;
}

export async function sendWablasMessage(
  input: SendWablasMessageInput,
): Promise<SendWablasMessageResult> {
  assertNoSensitiveLeakage(input.message);
  const phone = normalizeWablasPhone(input.phoneE164);
  const authHeader = buildWablasAuthorizationHeader(
    input.token,
    input.secretKey,
  );
  const fetchFn = input.fetchImpl ?? fetch;
  const endpoint = input.apiUrl?.trim() || DEFAULT_WABLAS_API_URL;

  try {
    const response = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: [
          {
            phone,
            message: input.message,
          },
        ],
      }),
    });

    let json: unknown = null;
    try {
      json = await response.json();
    } catch {
      json = null;
    }

    const parsed = (
      typeof json === "object" && json !== null ? json : {}
    ) as {
      status?: boolean;
      message?: string;
      data?: { messages?: Array<{ id?: string; status?: string }> };
    };

    const providerMessageId = parsed.data?.messages?.[0]?.id ?? null;
    const isSuccess = response.ok && parsed.status !== false;

    return {
      ok: isSuccess,
      httpStatus: response.status,
      providerMessageId,
      errorMessage: isSuccess
        ? null
        : (parsed.message ?? `Wablas HTTP ${response.status}`),
      sanitizedPayload: sanitizeProviderResponse(json),
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 0,
      providerMessageId: null,
      errorMessage:
        err instanceof Error ? err.message : "Network error calling Wablas",
      sanitizedPayload: null,
    };
  }
}
