import "server-only";

import crypto from "node:crypto";
import { apiError } from "@/lib/api/response";
import { encryptField } from "@/lib/crypto/field-encryption";
import {
  FileValidationError,
  stripImageExif,
  validateUploadFile,
  type ImageAttachmentMime,
} from "@/lib/security/file-validator";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { triggerAttachmentScan } from "@/lib/storage/scan-trigger";
import type { NextResponse } from "next/server";

export interface UploadedAttachmentInfo {
  id: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  scanStatus: string;
  createdAt: string;
}

export async function uploadValidatedEvidenceFile(input: {
  reportId: string;
  uploadedByProfileId: string | null;
  file: File;
  requestId: string;
}): Promise<
  | { ok: true; attachment: UploadedAttachmentInfo }
  | { ok: false; response: NextResponse }
> {
  const admin = createSupabaseAdminClient();
  const { count: existingCount, error: countError } = await admin
    .from("report_attachments")
    .select("id", { count: "exact", head: true })
    .eq("report_id", input.reportId);

  if (countError) {
    return {
      ok: false,
      response: apiError(
        "DATABASE_ERROR",
        "Gagal memeriksa jumlah lampiran laporan.",
        500,
        undefined,
        input.requestId,
      ),
    };
  }

  const rawBuffer = Buffer.from(await input.file.arrayBuffer());
  let validated;
  try {
    validated = validateUploadFile({
      buffer: rawBuffer,
      declaredMimeType: input.file.type || undefined,
      existingFileCount: existingCount ?? 0,
    });
  } catch (err) {
    if (err instanceof FileValidationError) {
      return {
        ok: false,
        response: apiError(
          err.code,
          err.message,
          400,
          undefined,
          input.requestId,
        ),
      };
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

  const objectPath = `${input.reportId}/${crypto.randomUUID()}.${validated.extension}`;
  const { error: uploadError } = await admin.storage
    .from("report-evidence")
    .upload(objectPath, finalBuffer, {
      contentType: validated.detectedMime,
      upsert: false,
    });

  if (uploadError) {
    return {
      ok: false,
      response: apiError(
        "STORAGE_UPLOAD_FAILED",
        "Gagal menyimpan file bukti ke penyimpanan aman.",
        500,
        undefined,
        input.requestId,
      ),
    };
  }

  const safeDisplayName = input.file.name.slice(0, 180) || "bukti";
  const filenameEnc = encryptField(safeDisplayName);
  const { data: inserted, error: insertError } = await admin
    .from("report_attachments")
    .insert({
      report_id: input.reportId,
      uploaded_by_profile_id: input.uploadedByProfileId,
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
    return {
      ok: false,
      response: apiError(
        "ATTACHMENT_RECORD_FAILED",
        "Gagal mencatat metadata lampiran bukti.",
        500,
        undefined,
        input.requestId,
      ),
    };
  }

  void triggerAttachmentScan(inserted.id as string);

  return {
    ok: true,
    attachment: {
      id: inserted.id as string,
      originalFilename: safeDisplayName,
      mimeType: inserted.mime_type as string,
      fileSizeBytes: Number(inserted.file_size_bytes),
      scanStatus: inserted.scan_status as string,
      createdAt: inserted.created_at as string,
    },
  };
}
