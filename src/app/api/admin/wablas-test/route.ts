import { parseJsonBody } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { wablasTestSchema } from "@/lib/validations/admin";

export async function POST(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(request, wablasTestSchema, auth.requestId);
  if (!body.ok) return body.response;

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_WABLAS_TEST_REQUESTED",
    resourceType: "wablas_integration",
    metadata: { targetSuffix: body.data.phone_e164.slice(-4) },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const internalSecret = process.env.INTERNAL_EDGE_SHARED_SECRET?.trim();

  if (!supabaseUrl || !internalSecret) {
    return apiError(
      "WABLAS_EDGE_NOT_CONFIGURED",
      "NEXT_PUBLIC_SUPABASE_URL atau INTERNAL_EDGE_SHARED_SECRET belum dikonfigurasi pada server.",
      503,
      undefined,
      auth.requestId,
    );
  }

  try {
    const edgeResponse = await fetch(
      `${supabaseUrl}/functions/v1/process-notification-outbox`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-internal-secret": internalSecret,
        },
        body: JSON.stringify({
          mode: "test",
          phoneE164: body.data.phone_e164,
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );

    const payload = (await edgeResponse.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      providerMessageId?: string | null;
    } | null;

    if (!edgeResponse.ok || !payload?.ok) {
      return apiError(
        "WABLAS_TEST_FAILED",
        payload?.error ??
          `Edge Function Wablas mengembalikan HTTP ${edgeResponse.status}.`,
        502,
        undefined,
        auth.requestId,
      );
    }

    return apiSuccess(
      {
        sent: true,
        providerMessageId: payload.providerMessageId ?? null,
      },
      { requestId: auth.requestId },
    );
  } catch (err) {
    return apiError(
      "WABLAS_EDGE_UNREACHABLE",
      err instanceof Error
        ? `Gagal menghubungi Edge Function Wablas: ${err.message}`
        : "Gagal menghubungi Edge Function Wablas.",
      503,
      undefined,
      auth.requestId,
    );
  }
}
