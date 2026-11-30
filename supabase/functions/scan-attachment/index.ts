import {
  createEdgeAdminClient,
  jsonResponse,
  verifyInternalSecret,
} from "../_shared/auth.ts";

const EICAR_SIGNATURE =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

function detectMime(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;
  const headText = new TextDecoder("latin1")
    .decode(bytes.subarray(0, 512))
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith("<svg") ||
    headText.startsWith("<!doctype html") ||
    headText.startsWith("<html") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("#!")
  ) {
    return null;
  }
  // Reject MZ / ELF / ZIP
  if (
    (bytes[0] === 0x4d && bytes[1] === 0x5a) ||
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) ||
    (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)
  ) {
    return null;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  const prefix = new TextDecoder("latin1").decode(bytes.subarray(0, 12));
  if (prefix.startsWith("RIFF") && prefix.slice(8, 12) === "WEBP") {
    return "image/webp";
  }
  if (prefix.startsWith("RIFF") && prefix.slice(8, 12) === "WAVE") {
    return "audio/wav";
  }
  if (prefix.startsWith("%PDF-")) {
    return "application/pdf";
  }
  if (prefix.slice(4, 8) === "ftyp") {
    return "audio/mp4";
  }
  if (
    prefix.startsWith("ID3") ||
    (bytes[0] === 0xff && (bytes[1] === 0xfb || bytes[1] === 0xf3 || bytes[1] === 0xf2 || bytes[1] === 0xe3))
  ) {
    return "audio/mpeg";
  }
  return null;
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }
  if (!verifyInternalSecret(request)) {
    return jsonResponse({ ok: false, error: "Unauthorized" }, 401);
  }

  const body = (await request.json().catch(() => null)) as {
    attachmentId?: string;
  } | null;
  if (!body?.attachmentId) {
    return jsonResponse({ ok: false, error: "attachmentId is required" }, 400);
  }

  const admin = createEdgeAdminClient();
  const { data: att, error } = await admin
    .from("report_attachments")
    .select("id, report_id, storage_bucket, storage_object_path, mime_type")
    .eq("id", body.attachmentId)
    .maybeSingle();

  if (error || !att) {
    return jsonResponse({ ok: false, error: "Attachment not found" }, 404);
  }

  await admin
    .from("report_attachments")
    .update({ scan_status: "scanning" })
    .eq("id", att.id);

  const { data: fileBlob, error: downloadError } = await admin.storage
    .from(att.storage_bucket as string)
    .download(att.storage_object_path as string);

  if (downloadError || !fileBlob) {
    await admin
      .from("report_attachments")
      .update({
        scan_status: "scan_failed",
        scanned_at: new Date().toISOString(),
        scan_detail: "Failed to download object from private storage.",
      })
      .eq("id", att.id);
    return jsonResponse({ ok: false, status: "scan_failed" }, 500);
  }

  const bytes = new Uint8Array(await fileBlob.arrayBuffer());
  const latin1 = new TextDecoder("latin1").decode(bytes);
  let status: "clean" | "infected" | "scan_failed" = "clean";
  let detail = "Verified magic bytes and malware checks passed.";

  const detectedMime = detectMime(bytes);
  if (latin1.includes(EICAR_SIGNATURE)) {
    status = "infected";
    detail = "EICAR malware signature detected.";
  } else if (!detectedMime || detectedMime !== att.mime_type) {
    status = "infected";
    detail = "Magic bytes mismatch or disallowed file structure.";
  } else if (
    detectedMime === "application/pdf" &&
    /\/(?:JavaScript|JS|Launch|OpenAction|AA)\b/.test(latin1)
  ) {
    status = "infected";
    detail = "Dangerous active script detected inside PDF.";
  } else {
    const extEndpoint = Deno.env.get("MALWARE_SCANNER_ENDPOINT")?.trim();
    const extKey = Deno.env.get("MALWARE_SCANNER_API_KEY")?.trim();
    if (extEndpoint) {
      try {
        const extRes = await fetch(extEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            ...(extKey ? { Authorization: `Bearer ${extKey}` } : {}),
          },
          body: bytes,
        });
        if (!extRes.ok) {
          status = "scan_failed";
          detail = `External scanner returned HTTP ${extRes.status}.`;
        } else {
          const extJson = (await extRes.json().catch(() => ({}))) as {
            infected?: boolean;
            clean?: boolean;
            reason?: string;
          };
          if (extJson.infected === true || extJson.clean === false) {
            status = "infected";
            detail = extJson.reason ?? "External malware scanner flagged file.";
          }
        }
      } catch {
        status = "scan_failed";
        detail = "External malware scanner unreachable.";
      }
    }
  }

  if (status === "infected") {
    await admin.storage
      .from(att.storage_bucket as string)
      .remove([att.storage_object_path as string]);
    await admin.from("audit_logs").insert({
      actor_profile_id: null,
      actor_role: null,
      action: "ATTACHMENT_MALWARE_QUARANTINED",
      resource_type: "report_attachments",
      resource_id: att.id,
      metadata: { report_id: att.report_id, detail },
    });
  }

  await admin
    .from("report_attachments")
    .update({
      scan_status: status,
      scanned_at: new Date().toISOString(),
      scan_detail: detail,
    })
    .eq("id", att.id);

  return jsonResponse({ ok: true, status, detail });
});
