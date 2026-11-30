import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  detectMagicMime,
  FileValidationError,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_REPORT,
  stripImageExif,
  validateUploadFile,
} from "@/lib/security/file-validator";

describe("file-validator", () => {
  it("detects allowed magic bytes and rejects disguised executables or SVG/HTML", () => {
    const pngHeader = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    expect(detectMagicMime(pngHeader)).toBe("image/png");

    const pdfHeader = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj", "latin1");
    expect(detectMagicMime(pdfHeader)).toBe("application/pdf");

    const exeSpoofed = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    expect(detectMagicMime(exeSpoofed)).toBeNull();

    const svgSpoofed = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectMagicMime(svgSpoofed)).toBeNull();

    expect(() =>
      validateUploadFile({
        buffer: exeSpoofed,
        declaredMimeType: "image/jpeg",
      }),
    ).toThrowError(FileValidationError);
  });

  it("rejects MIME mismatch, oversized files, >5 files, and active-script PDFs", () => {
    const pngBuffer = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);

    expect(() =>
      validateUploadFile({
        buffer: pngBuffer,
        declaredMimeType: "image/jpeg",
      }),
    ).toThrowError(/tidak sesuai/i);

    expect(() =>
      validateUploadFile({
        buffer: pngBuffer,
        declaredMimeType: "image/png",
        existingFileCount: MAX_FILES_PER_REPORT,
      }),
    ).toThrowError(/Maksimal 5 file/i);

    const oversized = new Uint8Array(MAX_FILE_SIZE_BYTES + 1);
    oversized.set(pngBuffer, 0);
    expect(() =>
      validateUploadFile({
        buffer: oversized,
        declaredMimeType: "image/png",
      }),
    ).toThrowError(/10 MB/i);

    const scriptPdf = Buffer.from(
      "%PDF-1.7\n1 0 obj\n<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>\nendobj",
      "latin1",
    );
    expect(() =>
      validateUploadFile({
        buffer: scriptPdf,
        declaredMimeType: "application/pdf",
      }),
    ).toThrowError(/skrip/i);
  });

  it("strips EXIF metadata from JPEG images via sharp while keeping valid image output", async () => {
    const jpegWithExif = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 3,
        background: { r: 37, g: 99, b: 235 },
      },
    })
      .jpeg()
      .withMetadata({
        exif: {
          IFD0: {
            Make: "TestPhoneSecret",
            Model: "Model-GPS-Leak",
          },
        },
      })
      .toBuffer();

    const beforeMeta = await sharp(jpegWithExif).metadata();
    expect(beforeMeta.exif).toBeDefined();

    const cleaned = await stripImageExif(jpegWithExif, "image/jpeg");
    const afterMeta = await sharp(cleaned).metadata();
    expect(afterMeta.exif).toBeUndefined();
    expect(detectMagicMime(cleaned)).toBe("image/jpeg");
  });
});
