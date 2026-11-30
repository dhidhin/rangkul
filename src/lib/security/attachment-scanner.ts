import {
  detectMagicMime,
  hasDangerousPdfTokens,
  type AllowedAttachmentMime,
} from "@/lib/security/file-validator";

// Standard anti-malware EICAR test string (safe benign pattern recognized by AV scanners).
export const EICAR_TEST_SIGNATURE =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export interface AttachmentScanEvaluation {
  status: "clean" | "infected" | "scan_failed";
  detail: string;
}

export async function evaluateAttachmentScanResult(input: {
  buffer: Uint8Array;
  expectedMime: AllowedAttachmentMime;
  externalScannerEndpoint?: string;
  externalScannerApiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<AttachmentScanEvaluation> {
  const textSample = Buffer.from(input.buffer).toString("latin1");
  if (textSample.includes(EICAR_TEST_SIGNATURE)) {
    return {
      status: "infected",
      detail: "Malware signature detected (EICAR).",
    };
  }

  const detected = detectMagicMime(input.buffer);
  if (!detected || detected !== input.expectedMime) {
    return {
      status: "infected",
      detail: "File magic bytes mismatch or disallowed binary content.",
    };
  }

  if (detected === "application/pdf" && hasDangerousPdfTokens(input.buffer)) {
    return {
      status: "infected",
      detail: "Active JavaScript/Launch action detected inside PDF.",
    };
  }

  const endpoint = input.externalScannerEndpoint?.trim();
  if (endpoint) {
    const fetchFn = input.fetchImpl ?? fetch;
    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          ...(input.externalScannerApiKey
            ? { Authorization: `Bearer ${input.externalScannerApiKey}` }
            : {}),
        },
        body: Buffer.from(input.buffer),
      });

      if (!response.ok) {
        return {
          status: "scan_failed",
          detail: `External scanner returned HTTP ${response.status}.`,
        };
      }

      const json = (await response.json()) as {
        infected?: boolean;
        clean?: boolean;
        reason?: string;
      };

      if (json.infected === true || json.clean === false) {
        return {
          status: "infected",
          detail: json.reason ?? "External malware scanner flagged attachment.",
        };
      }
    } catch (err) {
      return {
        status: "scan_failed",
        detail:
          err instanceof Error
            ? `External scanner unavailable: ${err.message}`
            : "External scanner unavailable.",
      };
    }
  }

  return {
    status: "clean",
    detail: "Verified magic bytes and security checks passed.",
  };
}
