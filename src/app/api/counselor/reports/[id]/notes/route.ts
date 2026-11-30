import { parseJsonBody, validateUuidParam } from "@/lib/api/admin-helpers";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/auth/session";
import {
  counselorInactiveResponse,
  getActiveCounselorContext,
  loadSafeProfileNames,
} from "@/lib/counselor/context";
import { decryptField, encryptField } from "@/lib/crypto/field-encryption";
import { writeAuditLog } from "@/lib/security/audit";
import { createCaseNoteSchema } from "@/lib/validations/counselor";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const { data, error } = await auth.supabase
    .from("case_notes")
    .select(
      "id, author_teacher_id, content_encrypted, created_at, teachers(profile_id)",
    )
    .eq("report_id", idCheck.id)
    .order("created_at", { ascending: false });

  if (error) {
    return apiError(
      "NOTES_LOAD_FAILED",
      "Gagal memuat catatan internal kasus.",
      500,
      undefined,
      auth.requestId,
    );
  }

  const profileIds = (data ?? [])
    .map((n) => {
      const t = n.teachers as unknown as { profile_id: string } | null;
      return t?.profile_id ?? "";
    })
    .filter(Boolean);
  const nameMap = await loadSafeProfileNames(profileIds);

  const notes = (data ?? []).map((n) => {
    const t = n.teachers as unknown as { profile_id: string } | null;
    return {
      id: n.id as string,
      authorName: t?.profile_id
        ? (nameMap.get(t.profile_id) ?? "Guru BK")
        : "Guru BK",
      isOwnNote: n.author_teacher_id === ctx.teacherId,
      content: decryptField(n.content_encrypted as string),
      createdAt: n.created_at as string,
    };
  });

  return apiSuccess(notes, { requestId: auth.requestId });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth(request, { allowedRoles: ["counselor"] });
  if (!auth.ok) return auth.response;

  const ctx = await getActiveCounselorContext(auth.supabase, auth.user.id);
  if (!ctx) return counselorInactiveResponse(auth.requestId);

  const { id } = await context.params;
  const idCheck = validateUuidParam(id, auth.requestId);
  if (!idCheck.ok) return idCheck.response;

  const body = await parseJsonBody(
    request,
    createCaseNoteSchema,
    auth.requestId,
  );
  if (!body.ok) return body.response;

  const encrypted = encryptField(body.data.content);
  const { data: inserted, error } = await auth.supabase
    .from("case_notes")
    .insert({
      report_id: idCheck.id,
      author_teacher_id: ctx.teacherId,
      content_encrypted: encrypted.ciphertext,
      encryption_key_id: encrypted.keyId,
    })
    .select("id, created_at")
    .single();

  if (error || !inserted) {
    return apiError(
      "NOTE_CREATE_FAILED",
      "Gagal menyimpan catatan internal kasus.",
      500,
      undefined,
      auth.requestId,
    );
  }

  await writeAuditLog({
    actorProfileId: auth.user.id,
    actorRole: auth.user.role,
    action: "COUNSELOR_CASE_NOTE_ADDED",
    resourceType: "case_notes",
    resourceId: inserted.id as string,
    metadata: { report_id: idCheck.id },
  });

  return apiSuccess(
    {
      id: inserted.id as string,
      authorName: auth.user.fullName,
      isOwnNote: true,
      content: body.data.content,
      createdAt: inserted.created_at as string,
    },
    { status: 201, requestId: auth.requestId },
  );
}
