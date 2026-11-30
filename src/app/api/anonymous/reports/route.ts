import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { parseJsonBody } from "@/lib/api/admin-helpers";
import {
  attachAnonymousSessionCookie,
  getAnonymousCryptoSecrets,
} from "@/lib/anonymous/session";
import {
  createAnonymousSessionToken,
  DEFAULT_ANONYMOUS_TOKEN_EXPIRY_DAYS,
  generateAccessToken,
  generateRecoveryCode,
  generateReportNumber,
  hashAnonymousSecret,
  normalizeRecoveryCode,
} from "@/lib/crypto/anonymous-token";
import {
  encryptField,
  encryptOptionalField,
  FieldEncryptionError,
} from "@/lib/crypto/field-encryption";
import { enqueueReportCreatedNotifications } from "@/lib/notifications/outbox";
import { writeAuditLog } from "@/lib/security/audit";
import { verifyOriginHeader } from "@/lib/security/csrf";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createReportInputSchema } from "@/lib/validations/report";
import { resolveEffectiveUrgency } from "@/lib/workflows/case-state-machine";
import type { UrgencyLevel } from "@/types/domain";

export async function POST(request: Request) {
  const requestId = createRequestId();
  const allowedOrigin =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  if (!verifyOriginHeader(request, allowedOrigin)) {
    return apiError(
      "CSRF_ORIGIN_MISMATCH",
      "Permintaan ditolak: sumber asal tidak sesuai.",
      403,
      undefined,
      requestId,
    );
  }

  // Rate limit using an ephemeral global bucket without inspecting or logging IP/UA.
  const rateCheck = await getRateLimiter().consume(
    "global-anon-submit",
    "PUBLIC_ANON_SUBMIT",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Terlalu banyak pengaduan dikirim dalam waktu singkat. Silakan coba beberapa menit lagi.",
      429,
      undefined,
      requestId,
    );
  }

  const parsedBody = await parseJsonBody(
    request,
    createReportInputSchema,
    requestId,
  );
  if (!parsedBody.ok) return parsedBody.response;

  const admin = createSupabaseAdminClient();
  const { data: category, error: catError } = await admin
    .from("categories")
    .select("id, name, default_urgency, is_active")
    .eq("id", parsedBody.data.category_id)
    .eq("is_active", true)
    .maybeSingle();

  if (catError || !category) {
    return apiError(
      "INVALID_CATEGORY",
      "Kategori pengaduan tidak ditemukan atau sudah tidak aktif.",
      400,
      undefined,
      requestId,
    );
  }

  if (parsedBody.data.reported_class_id) {
    const { data: cls } = await admin
      .from("classes")
      .select("id")
      .eq("id", parsedBody.data.reported_class_id)
      .eq("is_active", true)
      .maybeSingle();
    if (!cls) {
      return apiError(
        "INVALID_CLASS",
        "Kelas yang dipilih tidak valid atau sudah nonaktif.",
        400,
        undefined,
        requestId,
      );
    }
  }

  let secrets: { pepper: string; sessionSecret: string };
  let titleEnc: { ciphertext: string; keyId: string };
  let chronologyEnc: { ciphertext: string; keyId: string };
  let locationEnc: { ciphertext: string; keyId: string };
  let encryptedParties: Array<{
    party_role: string;
    name_encrypted: string;
    class_or_relation_encrypted: string | null;
    notes_encrypted: string | null;
    encryption_key_id: string;
  }>;

  try {
    secrets = getAnonymousCryptoSecrets();
    titleEnc = encryptField(parsedBody.data.title);
    chronologyEnc = encryptField(parsedBody.data.chronology);
    locationEnc = encryptField(parsedBody.data.location);
    encryptedParties = parsedBody.data.parties.map((p) => {
      const nameEnc = encryptField(p.name);
      const relEnc = encryptOptionalField(p.class_or_relation);
      const notesEnc = encryptOptionalField(p.notes);
      return {
        party_role: p.party_role,
        name_encrypted: nameEnc.ciphertext,
        class_or_relation_encrypted: relEnc?.ciphertext ?? null,
        notes_encrypted: notesEnc?.ciphertext ?? null,
        encryption_key_id: nameEnc.keyId,
      };
    });
  } catch (err) {
    if (err instanceof FieldEncryptionError || err instanceof Error) {
      return apiError(
        "SERVER_CRYPTO_UNAVAILABLE",
        "Layanan enkripsi laporan belum siap. Hubungi administrator.",
        503,
        undefined,
        requestId,
      );
    }
    throw err;
  }

  const effectiveUrgency = resolveEffectiveUrgency(
    category.default_urgency as UrgencyLevel,
    parsedBody.data.is_emergency,
  );

  const { data: expirySetting } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", "anonymous_token_expiry_days")
    .maybeSingle();
  const expiryDays = Math.min(
    Math.max(Number(expirySetting?.value ?? DEFAULT_ANONYMOUS_TOKEN_EXPIRY_DAYS), 7),
    365,
  );
  const expiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);

  let reportNumber = generateReportNumber();
  let createdReportId: string | null = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: inserted, error: insertError } = await admin
      .from("reports")
      .insert({
        report_number: reportNumber,
        category_id: category.id,
        reported_class_id: parsedBody.data.reported_class_id ?? null,
        is_anonymous: true,
        status: "submitted",
        urgency: effectiveUrgency,
        is_emergency: parsedBody.data.is_emergency,
        title_encrypted: titleEnc.ciphertext,
        chronology_encrypted: chronologyEnc.ciphertext,
        location_encrypted: locationEnc.ciphertext,
        encryption_key_id: titleEnc.keyId,
        incident_at: new Date(parsedBody.data.incident_at).toISOString(),
      })
      .select("id")
      .single();

    if (!insertError && inserted) {
      createdReportId = inserted.id as string;
      break;
    }

    if (insertError?.code === "23505") {
      reportNumber = generateReportNumber();
      continue;
    }

    return apiError(
      "REPORT_CREATE_FAILED",
      "Gagal menyimpan pengaduan Anda. Silakan coba kembali.",
      500,
      undefined,
      requestId,
    );
  }

  if (!createdReportId) {
    return apiError(
      "REPORT_NUMBER_COLLISION",
      "Gagal menghasilkan nomor laporan unik. Silakan coba kembali.",
      500,
      undefined,
      requestId,
    );
  }

  const accessToken = generateAccessToken();
  const recoveryCode = generateRecoveryCode();
  const tokenHash = hashAnonymousSecret(accessToken, secrets.pepper);
  const recoveryCodeHash = hashAnonymousSecret(
    normalizeRecoveryCode(recoveryCode),
    secrets.pepper,
  );

  const { error: accessError } = await admin.from("anonymous_access").insert({
    report_id: createdReportId,
    token_hash: tokenHash,
    recovery_code_hash: recoveryCodeHash,
    token_version: 1,
    expires_at: expiresAt.toISOString(),
  });

  if (accessError) {
    await admin.from("reports").delete().eq("id", createdReportId);
    return apiError(
      "ANONYMOUS_ACCESS_CREATE_FAILED",
      "Gagal menerbitkan kredensial akses anonim.",
      500,
      undefined,
      requestId,
    );
  }

  if (encryptedParties.length > 0) {
    await admin.from("report_parties").insert(
      encryptedParties.map((p) => ({
        report_id: createdReportId,
        ...p,
      })),
    );
  }

  await Promise.all([
    admin.from("case_status_history").insert({
      report_id: createdReportId,
      from_status: null,
      to_status: "submitted",
      from_urgency: null,
      to_urgency: effectiveUrgency,
      changed_by_profile_id: null,
    }),
    admin.from("consent_records").insert({
      profile_id: null,
      report_id: createdReportId,
      consent_type: "report_submission",
      policy_version: "v1.0",
      granted: true,
    }),
  ]);

  // Non-blocking notifications & sanitized audit entry
  await enqueueReportCreatedNotifications({
    reportId: createdReportId,
    reportNumber,
    categoryName: category.name as string,
    urgency: effectiveUrgency,
    isEmergency: parsedBody.data.is_emergency,
  });

  await writeAuditLog({
    actorProfileId: null,
    actorRole: null,
    action: "ANONYMOUS_REPORT_CREATED",
    resourceType: "reports",
    resourceId: createdReportId,
    metadata: {
      urgency: effectiveUrgency,
      is_emergency: parsedBody.data.is_emergency,
    },
  });

  const sessionToken = createAnonymousSessionToken(
    { reportId: createdReportId, tokenVersion: 1 },
    secrets.sessionSecret,
  );

  const response = apiSuccess(
    {
      reportId: createdReportId,
      reportNumber,
      accessToken,
      recoveryCode,
      expiresAt: expiresAt.toISOString(),
      urgency: effectiveUrgency,
      isEmergency: parsedBody.data.is_emergency,
    },
    { status: 201, requestId },
  );
  attachAnonymousSessionCookie(response, sessionToken);
  return response;
}
