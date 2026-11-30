import "server-only";

/**
 * Triggers the Supabase Edge Function `scan-attachment` without blocking or
 * failing the user's upload response if the Edge Function is offline.
 */
export async function triggerAttachmentScan(
  attachmentId: string,
): Promise<void> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const internalSecret = process.env.INTERNAL_EDGE_SHARED_SECRET?.trim();

  if (!supabaseUrl || !internalSecret) {
    return;
  }

  try {
    await fetch(`${supabaseUrl}/functions/v1/scan-attachment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": internalSecret,
      },
      body: JSON.stringify({ attachmentId }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Attachment stays 'pending' (fail-closed) until scanned.
  }
}
