export interface WablasSendResult {
  ok: boolean;
  httpStatus: number;
  providerMessageId: string | null;
  errorMessage: string | null;
  sanitizedPayload: Record<string, unknown> | null;
}

export function calculateBackoffSeconds(attemptNumber: number): number {
  const base = Math.min(60 * 2 ** (Math.max(1, attemptNumber) - 1), 960);
  const jitter = Math.random() * 0.15;
  return Math.round(base * (1 + jitter));
}

function assertSafeWhatsappMessage(message: string): void {
  const lower = message.toLowerCase();
  if (
    lower.includes("storage/v1/object/sign") ||
    lower.includes("token=") ||
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(message)
  ) {
    throw new Error("Redaction guard blocked unsafe WhatsApp message.");
  }
}

export async function sendViaWablasV2(
  phoneE164: string,
  message: string,
): Promise<WablasSendResult> {
  assertSafeWhatsappMessage(message);

  const token = Deno.env.get("WABLAS_TOKEN")?.trim() ?? "";
  const secretKey = Deno.env.get("WABLAS_SECRET_KEY")?.trim() ?? "";
  const apiUrl =
    Deno.env.get("WABLAS_API_URL")?.trim() ||
    "https://wablas.com/api/v2/send-message";

  if (!token || !secretKey) {
    return {
      ok: false,
      httpStatus: 503,
      providerMessageId: null,
      errorMessage: "WABLAS_TOKEN or WABLAS_SECRET_KEY not configured.",
      sanitizedPayload: null,
    };
  }

  const normalizedPhone = phoneE164.trim().replace(/^\+/, "");
  if (!/^[1-9][0-9]{7,14}$/.test(normalizedPhone)) {
    return {
      ok: false,
      httpStatus: 400,
      providerMessageId: null,
      errorMessage: "Invalid E.164 recipient phone number.",
      sanitizedPayload: null,
    };
  }

  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `${token}.${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: [{ phone: normalizedPhone, message }],
      }),
    });

    const raw = (await response.json().catch(() => null)) as {
      status?: boolean;
      message?: string;
      data?: { messages?: Array<{ id?: string }> };
    } | null;

    const ok = response.ok && raw?.status !== false;
    return {
      ok,
      httpStatus: response.status,
      providerMessageId: raw?.data?.messages?.[0]?.id ?? null,
      errorMessage: ok
        ? null
        : (raw?.message ?? `Wablas HTTP ${response.status}`),
      sanitizedPayload: raw
        ? {
            status: raw.status ?? null,
            message: typeof raw.message === "string" ? raw.message.slice(0, 200) : null,
          }
        : null,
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
