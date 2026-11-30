import crypto from "node:crypto";
import { apiError, apiSuccess } from "@/lib/api/response";
import { requireAnonymousSession } from "@/lib/anonymous/session";
import { encryptField } from "@/lib/crypto/field-encryption";
import {
  FileValidationError,
  stripImageExif,
  validateUploadFile,
  type ImageAttachmentMime,
} from "@/lib/security/file-validator";
import { getRateLimiter } from "@/lib/security/rate-limit";
import { triggerAttachmentScan } from "@/lib/storage/scan-trigger";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const session = await requireAnonymousSession(request, { checkCsrf: true });
  if (!session.ok) return session.response;

  const rateCheck = await getRateLimiter().consume(
    `upload:${session.reportId}`,
    "FILE_UPLOAD",
  );
  if (!rateCheck.allowed) {
    return apiError(
      "RATE_LIMITED",
      "Batas unggah file tercapai sementara. Silakan tunggu sebentar.",
      429,
      undefined,
      session.requestId,
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError(
      "INVALID_FORM_DATA",
      "Permintaan unggah bukti harus berupa multipart/form-data.",
      400,
      undefined,
      session.requestId,
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError(
      "FILE_REQUIRED",
      "File bukti wajib disertakan.",
      400,
      undefined,
      session.requestId,
    );
  }

  const admin = createSupabaseAdminClient();
  const { count: existingCount, error: countError } = await admin
    .from("report_attachments")
    .select("id", { count: "exact", head: true })
    .eq("report_id", session.reportId);

  if (countError) {
    return apiError(
      "DATABASE_ERROR",
      "Gagal memeriksa jumlah lampiran laporan.",
      500,
      undefined,
      session.requestId,
    );
  }

  const rawBuffer = Buffer.from(await file.arrayBuffer());
  let validated;
  try {
    validated = validateUploadFile({
      buffer: rawBuffer,
      declaredMimeType: file.type || undefined,
      existingFileCount: existingCount ?? 0,
    });
  } catch (err) {
    if (err instanceof FileValidationError) {
      return apiError(err.code, err.message, 400, undefined, session.requestId);
    }
    throw err;
  }

  let finalBuffer: Buffer = rawBuffer;
  let finalChecksum = validated.sha256Checksum;
  if (validated.isImage) {
    finalBuffer = await stripImageExif(
      rawBuffer,
      validated.detectedMime as ImageAttachmentMime,
    );
    finalChecksum = crypto
      .createHash("sha256")
      .update(finalBuffer)
      .digest("hex");
  }

  const objectPath = `${session.reportId}/${crypto.randomUUID()}.${validated.extension}`;
  const { error: uploadError } = await admin.storage
    .from("report-evidence")
    .upload(objectPath, finalBuffer, {
      contentType: validated.detectedMime,
      upsert: false,
    });

  if (uploadError) {
    return apiError(
      "STORAGE_UPLOAD_FAILED",
      "Gagal menyimpan file bukti ke penyimpanan aman.",
      500,
      undefined,
      session.requestId,
    );
  }

  const filenameEnc = encryptField(file.name.slice(0, 180) || "bukti");
  const { data: inserted, error: insertError } = await admin
    .from("report_attachments")
    .insert({
      report_id: session.reportId,
      uploaded_by_profile_id: null,
      storage_bucket: "report-evidence",
      storage_object_path: objectPath,
      original_filename_encrypted: filenameEnc.ciphertext,
      encryption_key_id: filenameEnc.keyId,
      mime_type: validated.detectedMime,
      file_size_bytes: finalBuffer.byteLength,
      sha256_checksum: finalChecksum,
      scan_status: "pending",
    })
    .select("id, mime_type, file_size_bytes, scan_status, created_at")
    .single();

  if (insertError || !inserted) {
    await admin.storage.from("report-evidence").remove([objectPath]);
    return apiError(
      "ATTACHMENT_RECORD_FAILED",
      "Gagal mencatat metadata lampiran bukti.",
      500,
      undefined,
      session.requestId,
    );
  }

  void triggerAttachmentScan(inserted.id as string);

  return apiSuccess(
    {
      id: inserted.id as string,
      originalFilename: file.name.slice(0, 180) || "bukti",
      mimeType: inserted.mime_type as string,
      fileSizeBytes: Number(inserted.file_size_bytes),
      scanStatus: inserted.scan_status as string,
      createdAt: inserted.created_at as string,
    },
    { status: 201, requestId: session.requestId },
  );
}
