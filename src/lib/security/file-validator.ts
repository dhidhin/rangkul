import crypto from "node:crypto";
import sharp from "sharp";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_FILES_PER_REPORT = 5;

export const ALLOWED_ATTACHMENT_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "audio/mpeg",
  "audio/mp4",
  "audio/wav",
] as const;

export type AllowedAttachmentMime = (typeof ALLOWED_ATTACHMENT_MIMES)[number];

export type ImageAttachmentMime = "image/jpeg" | "image/png" | "image/webp";

const MIME_ALIASES: Record<string, AllowedAttachmentMime> = {
  "image/jpg": "image/jpeg",
  "audio/mp3": "audio/mpeg",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
};

const MIME_TO_EXTENSION: Record<AllowedAttachmentMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/wav": "wav",
};

export class FileValidationError extends Error {
  constructor(
    public readonly code:
      | "TOO_MANY_FILES"
      | "EMPTY_FILE"
      | "FILE_TOO_LARGE"
      | "UNSUPPORTED_FILE_TYPE"
      | "MIME_MISMATCH"
      | "DANGEROUS_PDF_CONTENT",
    message: string,
  ) {
    super(message);
    this.name = "FileValidationError";
  }
}

export function normalizeDeclaredMime(mime: string): string {
  const lower = mime.trim().toLowerCase().split(";")[0]?.trim() ?? "";
  return MIME_ALIASES[lower] ?? lower;
}

function startsWithAscii(buffer: Uint8Array, prefix: string): boolean {
  if (buffer.length < prefix.length) {
    return false;
  }
  const slice = Buffer.from(buffer.subarray(0, prefix.length)).toString("latin1");
  return slice === prefix;
}

function isTextDangerousMarkup(buffer: Uint8Array): boolean {
  const sample = Buffer.from(buffer.subarray(0, 512))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  return (
    sample.startsWith("<svg") ||
    sample.startsWith("<!doctype html") ||
    sample.startsWith("<html") ||
    sample.startsWith("<?xml") ||
    sample.startsWith("#!")
  );
}

/**
 * Inspects actual file magic bytes and rejects executables, scripts, archives, and SVG/HTML.
 */
export function detectMagicMime(buffer: Uint8Array): AllowedAttachmentMime | null {
  if (buffer.length < 4) {
    return null;
  }

  // Block dangerous formats explicitly before any positive match.
  if (isTextDangerousMarkup(buffer)) {
    return null;
  }
  // Windows PE (MZ), ELF, ZIP (also covers .docx/.xlsx/.jar)
  if (
    (buffer[0] === 0x4d && buffer[1] === 0x5a) ||
    (buffer[0] === 0x7f &&
      buffer[1] === 0x45 &&
      buffer[2] === 0x4c &&
      buffer[3] === 0x46) ||
    (buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04)
  ) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // RIFF container: WEBP or WAV
  if (buffer.length >= 12 && startsWithAscii(buffer, "RIFF")) {
    const fourCc = Buffer.from(buffer.subarray(8, 12)).toString("latin1");
    if (fourCc === "WEBP") {
      return "image/webp";
    }
    if (fourCc === "WAVE") {
      return "audio/wav";
    }
  }

  // PDF: %PDF-
  if (startsWithAscii(buffer, "%PDF-")) {
    return "application/pdf";
  }

  // MP4 / M4A: offset 4 = "ftyp", offset 8..12 = brand
  if (buffer.length >= 12) {
    const boxType = Buffer.from(buffer.subarray(4, 8)).toString("latin1");
    if (boxType === "ftyp") {
      const brand = Buffer.from(buffer.subarray(8, 12)).toString("latin1");
      const allowedBrands = new Set([
        "M4A ",
        "M4B ",
        "mp41",
        "mp42",
        "isom",
        "iso2",
      ]);
      if (allowedBrands.has(brand)) {
        return "audio/mp4";
      }
    }
  }

  // MP3: ID3 tag or MPEG frame sync
  if (
    startsWithAscii(buffer, "ID3") ||
    (buffer[0] === 0xff &&
      (buffer[1] === 0xfb ||
        buffer[1] === 0xf3 ||
        buffer[1] === 0xf2 ||
        buffer[1] === 0xe3))
  ) {
    return "audio/mpeg";
  }

  return null;
}

export function hasDangerousPdfTokens(buffer: Uint8Array): boolean {
  const latin1 = Buffer.from(buffer).toString("latin1");
  return /\/(?:JavaScript|JS|Launch|OpenAction|AA)\b/.test(latin1);
}

export interface ValidatedUploadResult {
  detectedMime: AllowedAttachmentMime;
  extension: string;
  sizeBytes: number;
  sha256Checksum: string;
  isImage: boolean;
}

export function validateUploadFile(input: {
  buffer: Uint8Array;
  declaredMimeType?: string;
  existingFileCount?: number;
}): ValidatedUploadResult {
  const existingCount = input.existingFileCount ?? 0;
  if (existingCount >= MAX_FILES_PER_REPORT) {
    throw new FileValidationError(
      "TOO_MANY_FILES",
      `Maksimal ${MAX_FILES_PER_REPORT} file bukti per laporan.`,
    );
  }

  if (input.buffer.byteLength === 0) {
    throw new FileValidationError("EMPTY_FILE", "File tidak boleh kosong.");
  }

  if (input.buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    throw new FileValidationError(
      "FILE_TOO_LARGE",
      "Ukuran file melebihi batas maksimal 10 MB.",
    );
  }

  const detectedMime = detectMagicMime(input.buffer);
  if (!detectedMime) {
    throw new FileValidationError(
      "UNSUPPORTED_FILE_TYPE",
      "Format file tidak didukung atau terdeteksi tidak aman.",
    );
  }

  if (input.declaredMimeType) {
    const normalizedDeclared = normalizeDeclaredMime(input.declaredMimeType);
    if (normalizedDeclared !== detectedMime) {
      throw new FileValidationError(
        "MIME_MISMATCH",
        "Tipe file tidak sesuai dengan isi file sebenarnya.",
      );
    }
  }

  if (detectedMime === "application/pdf" && hasDangerousPdfTokens(input.buffer)) {
    throw new FileValidationError(
      "DANGEROUS_PDF_CONTENT",
      "Dokumen PDF mengandung skrip atau aksi otomatis yang tidak diizinkan.",
    );
  }

  const sha256Checksum = crypto
    .createHash("sha256")
    .update(input.buffer)
    .digest("hex");

  return {
    detectedMime,
    extension: MIME_TO_EXTENSION[detectedMime],
    sizeBytes: input.buffer.byteLength,
    sha256Checksum,
    isImage:
      detectedMime === "image/jpeg" ||
      detectedMime === "image/png" ||
      detectedMime === "image/webp",
  };
}

/**
 * Re-encodes image buffers using sharp without preserving EXIF/GPS/camera metadata.
 */
export async function stripImageExif(
  buffer: Buffer,
  mimeType: ImageAttachmentMime,
): Promise<Buffer> {
  const pipeline = sharp(buffer).rotate();
  switch (mimeType) {
    case "image/jpeg":
      return pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    case "image/png":
      return pipeline.png({ compressionLevel: 9 }).toBuffer();
    case "image/webp":
      return pipeline.webp({ quality: 86 }).toBuffer();
  }
}
