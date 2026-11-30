import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { verifyOriginHeader } from "@/lib/security/csrf";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const requestId = createRequestId();
  const allowedOrigin =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  if (!verifyOriginHeader(request, allowedOrigin)) {
    return apiError(
      "CSRF_ORIGIN_MISMATCH",
      "Permintaan keluar ditolak karena sumber asal tidak sesuai.",
      403,
      undefined,
      requestId,
    );
  }

  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }

  return apiSuccess({ loggedOut: true }, { requestId });
}
