import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  if (aBytes.length !== bBytes.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export function verifyInternalSecret(request: Request): boolean {
  const expected = Deno.env.get("INTERNAL_EDGE_SHARED_SECRET")?.trim() ?? "";
  const provided = request.headers.get("x-internal-secret")?.trim() ?? "";
  if (!expected || !provided) {
    return false;
  }
  return constantTimeEqual(provided, expected);
}

export function verifySecretValue(
  provided: string | null,
  expected: string,
): boolean {
  if (!provided || !expected) {
    return false;
  }
  return constantTimeEqual(provided.trim(), expected.trim());
}

export function createEdgeAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }
  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}
