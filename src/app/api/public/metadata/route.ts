import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const DEFAULT_METADATA = {
  maxAttachmentsPerReport: 5,
  maxAttachmentSizeMb: 10,
  anonymousTokenExpiryDays: 90,
  emergencyHotlines: {
    sapa129: "129",
    polisi: "110",
    school_bk_label: "Guru BK Piket Sekolah",
  },
};

export async function GET() {
  const requestId = createRequestId();

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return apiError(
      "SERVICE_UNAVAILABLE",
      "Layanan database belum dikonfigurasi.",
      503,
      undefined,
      requestId,
    );
  }

  const admin = createSupabaseAdminClient();
  const [catRes, clsRes, setRes] = await Promise.all([
    admin
      .from("categories")
      .select("id, slug, name, description, default_urgency, display_order")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    admin
      .from("classes")
      .select("id, code, name, grade_level")
      .eq("is_active", true)
      .order("grade_level", { ascending: true })
      .order("code", { ascending: true }),
    admin
      .from("system_settings")
      .select("key, value")
      .in("key", [
        "emergency_hotlines",
        "max_attachments_per_report",
        "max_attachment_size_mb",
        "anonymous_token_expiry_days",
      ])
      .eq("is_sensitive", false),
  ]);

  if (catRes.error || clsRes.error) {
    return apiError(
      "DATABASE_ERROR",
      "Gagal memuat metadata formulir pelaporan.",
      500,
      undefined,
      requestId,
    );
  }

  const settingsMap = new Map(
    (setRes.data ?? []).map((item) => [item.key as string, item.value]),
  );

  return apiSuccess(
    {
      categories: catRes.data ?? [],
      classes: clsRes.data ?? [],
      settings: {
        maxAttachmentsPerReport: Number(
          settingsMap.get("max_attachments_per_report") ??
            DEFAULT_METADATA.maxAttachmentsPerReport,
        ),
        maxAttachmentSizeMb: Number(
          settingsMap.get("max_attachment_size_mb") ??
            DEFAULT_METADATA.maxAttachmentSizeMb,
        ),
        anonymousTokenExpiryDays: Number(
          settingsMap.get("anonymous_token_expiry_days") ??
            DEFAULT_METADATA.anonymousTokenExpiryDays,
        ),
        emergencyHotlines:
          (settingsMap.get("emergency_hotlines") as typeof DEFAULT_METADATA.emergencyHotlines) ??
          DEFAULT_METADATA.emergencyHotlines,
      },
    },
    { requestId },
  );
}
