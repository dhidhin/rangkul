import {
  mapPostgresError,
  parseJsonBody,
  parsePaginationParams,
} from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import { encryptField, FieldEncryptionError } from "@/lib/crypto/field-encryption";
import { writeAuditLog } from "@/lib/security/audit";
import { createStudentSchema } from "@/lib/validations/admin";

export async function GET(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const parsedQuery = parsePaginationParams(request.url);
  if (!parsedQuery.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Parameter paginasi tidak valid.",
      400,
      parsedQuery.error.flatten(),
      auth.requestId,
    );
  }

  const { page, limit, search } = parsedQuery.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let query = auth.supabase
    .from("students")
    .select(
      "id, profile_id, class_id, nisn, is_active, created_at, updated_at, classes(id, code, name), profiles(id, full_name)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (search) {
    query = query.ilike("nisn", `%${search}%`);
  }

  const { data, count, error } = await query;
  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal memuat daftar siswa.",
    );
  }

  return apiSuccess(data ?? [], {
    requestId: auth.requestId,
    pagination: { page, limit, total: count ?? 0 },
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAuth(request, { allowedRoles: ["admin"] });
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody(request, createStudentSchema, auth.requestId);
  if (!body.ok) return body.response;

  let guardianPhoneEncrypted: string | null = null;
  let encryptionKeyId: string | null = null;

  if (body.data.guardian_phone) {
    try {
      const enc = encryptField(body.data.guardian_phone);
      guardianPhoneEncrypted = enc.ciphertext;
      encryptionKeyId = enc.keyId;
    } catch (err) {
      if (err instanceof FieldEncryptionError) {
        return apiError(
          "ENCRYPTION_UNAVAILABLE",
          "Konfigurasi enkripsi server belum tersedia untuk menyimpan nomor wali.",
          503,
          undefined,
          auth.requestId,
        );
      }
      throw err;
    }
  }

  const { data, error } = await auth.supabase
    .from("students")
    .insert({
      nisn: body.data.nisn,
      class_id: body.data.class_id,
      profile_id: body.data.profile_id ?? null,
      guardian_phone_encrypted: guardianPhoneEncrypted,
      encryption_key_id: encryptionKeyId,
      is_active: body.data.is_active,
    })
    .select("id, profile_id, class_id, nisn, is_active, created_at, updated_at")
    .single();

  if (error) {
    return mapPostgresError(
      error,
      auth.requestId,
      "Gagal menambahkan data siswa.",
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "ADMIN_STUDENT_CREATED",
    resourceType: "students",
    resourceId: data.id as string,
    metadata: { class_id: data.class_id, has_profile: Boolean(data.profile_id) },
  });

  return apiSuccess(data, { status: 201, requestId: auth.requestId });
}
