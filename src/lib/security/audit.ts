import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { redactSensitiveObject } from "@/lib/security/csrf";
import type { UserRole } from "@/types/domain";

export interface AuditLogInput {
  actorProfileId: string | null;
  actorRole: UserRole | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Appends an immutable audit entry via service_role after redacting sensitive keys.
 */
export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const sanitizedMetadata = redactSensitiveObject(input.metadata ?? {});

    await admin.from("audit_logs").insert({
      actor_profile_id: input.actorProfileId,
      actor_role: input.actorRole,
      action: input.action,
      resource_type: input.resourceType,
      resource_id: input.resourceId ?? null,
      metadata: sanitizedMetadata,
    });
  } catch (err) {
    // Audit logging should not crash already-authorized primary transactions,
    // but errors are reported safely without sensitive payloads.
    console.error("[audit_logs] Failed to record audit entry", {
      action: input.action,
      resourceType: input.resourceType,
      error: err instanceof Error ? err.message : "unknown_error",
    });
  }
}
