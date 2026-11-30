import type { PaginationMeta } from "@/types/domain";

const FIELD_LABELS: Record<string, string> = {
  email: "Email",
  password: "Kata sandi",
  full_name: "Nama lengkap",
  role: "Role",
  phone_e164: "Telepon",
  whatsapp_phone_e164: "No. WhatsApp",
  guardian_phone: "Telepon wali",
  code: "Kode kelas",
  name: "Nama",
  grade_level: "Tingkat kelas",
  academic_year: "Tahun ajaran",
  nisn: "NISN",
  class_id: "Kelas",
  profile_id: "Akun profil",
  slug: "Slug",
  title: "Ringkasan",
  chronology: "Kronologi",
  location: "Lokasi",
  incident_at: "Waktu kejadian",
};

interface FlattenedZodErrorLike {
  formErrors?: unknown;
  fieldErrors?: unknown;
}

/**
 * Combines generic API error messages with field-level Zod flatten() details
 * so UI forms surface actionable validation reasons directly to users.
 */
export function formatApiErrorMessage(
  baseMessage: string,
  details?: unknown,
): string {
  if (!details || typeof details !== "object") {
    return baseMessage;
  }

  const candidate = details as FlattenedZodErrorLike;
  const collected: string[] = [];

  if (Array.isArray(candidate.formErrors)) {
    for (const msg of candidate.formErrors) {
      if (typeof msg === "string" && msg.trim()) {
        collected.push(msg.trim());
      }
    }
  }

  if (
    candidate.fieldErrors &&
    typeof candidate.fieldErrors === "object" &&
    !Array.isArray(candidate.fieldErrors)
  ) {
    for (const [field, messages] of Object.entries(candidate.fieldErrors)) {
      if (!Array.isArray(messages)) continue;
      const label = FIELD_LABELS[field] ?? field;
      for (const msg of messages) {
        if (typeof msg === "string" && msg.trim()) {
          const text = msg.trim();
          collected.push(
            text.toLowerCase().includes(label.toLowerCase())
              ? text
              : `${label}: ${text}`,
          );
        }
      }
    }
  }

  const unique = Array.from(new Set(collected));
  if (unique.length === 0) {
    return baseMessage;
  }

  return `${baseMessage} (${unique.join("; ")})`;
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly requestId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export async function apiFetch<T>(
  url: string,
  init?: RequestInit,
): Promise<{ data: T; pagination?: PaginationMeta; requestId?: string }> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  const json = (await response.json()) as {
    data?: T;
    meta?: { requestId?: string; pagination?: PaginationMeta };
    error?: {
      code?: string;
      message?: string;
      details?: unknown;
      requestId?: string;
    };
  };

  if (!response.ok || json.error) {
    const baseMessage =
      json.error?.message ?? "Terjadi kesalahan saat memproses permintaan.";
    throw new ApiClientError(
      json.error?.code ?? "REQUEST_FAILED",
      formatApiErrorMessage(baseMessage, json.error?.details),
      response.status,
      json.error?.requestId,
      json.error?.details,
    );
  }

  return {
    data: json.data as T,
    pagination: json.meta?.pagination,
    requestId: json.meta?.requestId,
  };
}
