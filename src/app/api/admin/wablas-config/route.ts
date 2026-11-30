import { mapPostgresError, parseJsonBody } from "@/lib/api/admin-helpers";
import { apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/security/audit";
import { updateWablasConfigSchema } from "@/lib/validations/admin";

const WABLAS_SETTING_KEYS = [
  "wablas_notifications_enabled",
  "critical_sla_minutes",
  "anonymous_token_expiry_days",
  "emergency_hotlines",
] as const;

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("system_settings")
    .select("key, value, updated_at")
    .in("key", [...WABLAS_SETTING_KEYS])
    .eq("is_sensitive", false);

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memuat konfigurasi operasional Wablas.",
    );
  }

  const map = new Map((data ?? []).map((item) => [item.key as string, item.value]));

  return apiSuccess(
    {
      wablas_notifications_enabled: Boolean(
        map.get("wablas_notifications_enabled") ?? true,
      ),
      critical_sla_minutes: Number(map.get("critical_sla_minutes") ?? 15),
      anonymous_token_expiry_days: Number(
        map.get("anonymous_token_expiry_days") ?? 90,
      ),
      emergency_hotlines: (map.get("emergency_hotlines") as {
        sapa129?: string;
        polisi?: string;
        school_bk_label?: string;
      }) ?? {
        sapa129: "129",
        polisi: "110",
        school_bk_label: "Guru BK Piket Sekolah",
      },
      secretsStorageNote:
        "Kredensial Wablas disimpan eksklusif di Supabase Edge Function Secrets dan tidak pernah dikirim ke browser.",
    },
    { requestId: auth.requestId },
  );
}

export async function PATCH(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(
    request,
    updateWablasConfigSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const entries = [
    {
      key: "wablas_notifications_enabled",
      value: body.data.wablas_notifications_enabled,
      description:
        "Mengaktifkan atau menonaktifkan pengiriman notifikasi WhatsApp melalui outbox Wablas.",
      is_sensitive: false,
      updated_by_profile_id: auth.user.id,
    },
    {
      key: "critical_sla_minutes",
      value: body.data.critical_sla_minutes,
      description:
        "Target waktu respons awal Guru BK untuk laporan urgensi kritis (menit).",
      is_sensitive: false,
      updated_by_profile_id: auth.user.id,
    },
    {
      key: "anonymous_token_expiry_days",
      value: body.data.anonymous_token_expiry_days,
      description:
        "Masa berlaku default token pelacakan laporan anonim dalam hari.",
      is_sensitive: false,
      updated_by_profile_id: auth.user.id,
    },
    {
      key: "emergency_hotlines",
      value: body.data.emergency_hotlines,
      description:
        "Daftar kontak darurat publik yang ditampilkan pada formulir laporan.",
      is_sensitive: false,
      updated_by_profile_id: auth.user.id,
    },
  ];

  const { error } = await auth.supabase
    .from("system_settings")
    .upsert(entries, { onConflict: "key" });

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memperbarui konfigurasi operasional Wablas.",
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_WABLAS_CONFIG_UPDATED",
    resourceType: "system_settings",
    metadata: { keys: [...WABLAS_SETTING_KEYS] },
  });

  return apiSuccess(body.data, { requestId: auth.requestId });
}
