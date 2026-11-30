import { apiError } from "@/lib/api/response";
import { paginationQuerySchema, uuidParamSchema } from "@/lib/validations/admin";
import type { NextResponse } from "next/server";
import type { z } from "zod";

export function parsePaginationParams(url: string) {
  const { searchParams } = new URL(url);
  return paginationQuerySchema.safeParse({
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
    search: searchParams.get("search") ?? undefined,
  });
}

export function validateUuidParam(
  id: string,
  requestId: string,
): { ok: true; id: string } | { ok: false; response: NextResponse } {
  const parsed = uuidParamSchema.safeParse(id);
  if (!parsed.success) {
    return {
      ok: false,
      response: apiError(
        "INVALID_ID",
        "Parameter ID tidak valid.",
        400,
        parsed.error.flatten(),
        requestId,
      ),
    };
  }
  return { ok: true, id: parsed.data };
}

export async function parseJsonBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
  requestId: string,
): Promise<
  { ok: true; data: z.infer<T> } | { ok: false; response: NextResponse }
> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: apiError(
        "INVALID_JSON",
        "Body permintaan harus berupa JSON yang valid.",
        400,
        undefined,
        requestId,
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: apiError(
        "VALIDATION_ERROR",
        "Data yang dikirim tidak valid.",
        400,
        parsed.error.flatten(),
        requestId,
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

export function mapPostgresError(
  error: { code?: string; message: string },
  requestId: string,
  fallbackMessage: string,
): NextResponse {
  if (error.code === "23505") {
    return apiError(
      "DUPLICATE_ENTRY",
      "Data dengan kode atau identitas tersebut sudah terdaftar.",
      409,
      undefined,
      requestId,
    );
  }
  if (error.code === "23503") {
    return apiError(
      "REFERENCE_CONFLICT",
      "Data tidak dapat diproses karena masih terkait dengan data lain.",
      409,
      undefined,
      requestId,
    );
  }
  if (error.code === "PGRST116") {
    return apiError(
      "NOT_FOUND",
      "Data yang diminta tidak ditemukan.",
      404,
      undefined,
      requestId,
    );
  }

  return apiError("DATABASE_ERROR", fallbackMessage, 500, undefined, requestId);
}
