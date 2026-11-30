import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertNoSensitiveLeakage,
  buildRedactedWhatsappMessage,
} from "@/lib/wablas/redaction";
import type { UrgencyLevel } from "@/types/domain";

async function isWablasNotificationsEnabled(): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", "wablas_notifications_enabled")
    .maybeSingle();

  if (!data) {
    return true;
  }
  return Boolean(data.value);
}

async function triggerCriticalEdgeDispatch(
  reportId: string,
  referencePrefix: string,
): Promise<void> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const internalSecret = process.env.INTERNAL_EDGE_SHARED_SECRET;
  if (!supabaseUrl || !internalSecret) {
    return;
  }

  try {
    await fetch(`${supabaseUrl}/functions/v1/dispatch-critical-alert`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": internalSecret,
      },
      body: JSON.stringify({ reportId, referencePrefix }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Outbox entry with priority=100 guarantees reliable fallback delivery.
  }
}

/**
 * Enqueues redacted notifications for new reports without ever throwing back to callers.
 */
export async function enqueueReportCreatedNotifications(input: {
  reportId: string;
  reportNumber: string;
  categoryName: string;
  urgency: UrgencyLevel;
  isEmergency: boolean;
}): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const isCritical = input.urgency === "critical" || input.isEmergency;
    const eventType = isCritical ? "critical_report" : "new_report";

    const messageText = buildRedactedWhatsappMessage(
      isCritical
        ? {
            eventType: "critical_report",
            reportNumber: input.reportNumber,
            categoryName: input.categoryName,
          }
        : {
            eventType: "new_report",
            reportNumber: input.reportNumber,
            categoryName: input.categoryName,
            urgency: input.urgency,
          },
    );
    assertNoSensitiveLeakage(messageText);

    const { data: counselors } = await admin
      .from("teachers")
      .select("profile_id, whatsapp_phone_e164, is_on_duty")
      .eq("is_counselor", true)
      .eq("is_active", true);

    const targets = (counselors ?? []).filter(
      (c) => isCritical || Boolean(c.is_on_duty),
    );
    const activeTargets = targets.length > 0 ? targets : (counselors ?? []);

    if (activeTargets.length > 0) {
      await admin.from("notifications").insert(
        activeTargets.map((c) => ({
          recipient_profile_id: c.profile_id as string,
          report_id: input.reportId,
          event_type: eventType,
          title: isCritical
            ? `Peringatan Kritis: ${input.reportNumber}`
            : `Laporan Baru: ${input.reportNumber}`,
          body: messageText,
        })),
      );
    }

    const wablasEnabled = await isWablasNotificationsEnabled();
    if (!wablasEnabled) {
      return;
    }

    const outboxItems = activeTargets
      .filter((c) => typeof c.whatsapp_phone_e164 === "string" && c.whatsapp_phone_e164.length > 0)
      .map((c) => ({
        reference_id: `${eventType}:${input.reportId}:${c.profile_id as string}`,
        event_type: eventType,
        report_id: input.reportId,
        recipient_phone_e164: c.whatsapp_phone_e164 as string,
        message_text: messageText,
        priority: isCritical ? 100 : 10,
        status: "pending",
      }));

    if (outboxItems.length > 0) {
      await admin
        .from("notification_outbox")
        .upsert(outboxItems, { onConflict: "reference_id", ignoreDuplicates: true });
    }

    if (isCritical) {
      await triggerCriticalEdgeDispatch(
        input.reportId,
        `critical_report:${input.reportId}`,
      );
    }
  } catch (err) {
    console.error("[notifications] Enqueue report notification failed safely", {
      reportId: input.reportId,
      error: err instanceof Error ? err.message : "unknown_error",
    });
  }
}

/**
 * Enqueues redacted WhatsApp & in-app notifications when a reporter sends a chat message.
 */
export async function enqueueStudentMessageNotifications(input: {
  reportId: string;
  reportNumber: string;
}): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const messageText = buildRedactedWhatsappMessage({
      eventType: "new_student_message",
      reportNumber: input.reportNumber,
    });
    assertNoSensitiveLeakage(messageText);

    const { data: assignments } = await admin
      .from("case_assignments")
      .select("counselor_teacher_id, teachers(profile_id, whatsapp_phone_e164, is_active)")
      .eq("report_id", input.reportId)
      .eq("is_active", true);

    let targets: Array<{ profile_id: string; whatsapp_phone_e164: string | null }> = [];
    for (const row of assignments ?? []) {
      const teacher = row.teachers as unknown as {
        profile_id: string;
        whatsapp_phone_e164: string | null;
        is_active: boolean;
      } | null;
      if (teacher && teacher.is_active) {
        targets.push({
          profile_id: teacher.profile_id,
          whatsapp_phone_e164: teacher.whatsapp_phone_e164,
        });
      }
    }

    if (targets.length === 0) {
      const { data: onDuty } = await admin
        .from("teachers")
        .select("profile_id, whatsapp_phone_e164")
        .eq("is_counselor", true)
        .eq("is_active", true)
        .eq("is_on_duty", true);
      targets = (onDuty ?? []).map((t) => ({
        profile_id: t.profile_id as string,
        whatsapp_phone_e164: (t.whatsapp_phone_e164 as string | null) ?? null,
      }));
    }

    if (targets.length > 0) {
      await admin.from("notifications").insert(
        targets.map((t) => ({
          recipient_profile_id: t.profile_id,
          report_id: input.reportId,
          event_type: "new_student_message",
          title: `Pesan Baru: ${input.reportNumber}`,
          body: messageText,
        })),
      );
    }

    const wablasEnabled = await isWablasNotificationsEnabled();
    if (!wablasEnabled) {
      return;
    }

    const timestampSlot = Math.floor(Date.now() / 60_000);
    const outboxItems = targets
      .filter((t) => typeof t.whatsapp_phone_e164 === "string" && t.whatsapp_phone_e164.length > 0)
      .map((t) => ({
        reference_id: `new_student_message:${input.reportId}:${t.profile_id}:${timestampSlot}`,
        event_type: "new_student_message",
        report_id: input.reportId,
        recipient_phone_e164: t.whatsapp_phone_e164 as string,
        message_text: messageText,
        priority: 25,
        status: "pending",
      }));

    if (outboxItems.length > 0) {
      await admin
        .from("notification_outbox")
        .upsert(outboxItems, { onConflict: "reference_id", ignoreDuplicates: true });
    }
  } catch (err) {
    console.error("[notifications] Enqueue message notification failed safely", {
      reportId: input.reportId,
      error: err instanceof Error ? err.message : "unknown_error",
    });
  }
}

export async function enqueueCriticalEscalationNotification(input: {
  reportId: string;
  reportNumber: string;
  categoryName: string;
}): Promise<void> {
  await enqueueReportCreatedNotifications({
    reportId: input.reportId,
    reportNumber: input.reportNumber,
    categoryName: input.categoryName,
    urgency: "critical",
    isEmergency: true,
  });
}

export async function enqueueCounselingScheduledNotification(input: {
  sessionId: string;
  reportId: string | null;
  studentProfileId: string | null;
  scheduledStartAt: string;
  mode: "in_person" | "online";
}): Promise<void> {
  try {
    if (!input.studentProfileId) {
      return;
    }

    const admin = createSupabaseAdminClient();
    const sessionDateLabel = new Date(input.scheduledStartAt).toLocaleString(
      "id-ID",
      { dateStyle: "medium", timeStyle: "short" },
    );
    const modeLabel = input.mode === "online" ? "Daring" : "Tatap Muka";
    const messageText = buildRedactedWhatsappMessage({
      eventType: "counseling_scheduled",
      sessionDateLabel,
      modeLabel,
    });
    assertNoSensitiveLeakage(messageText);

    await admin.from("notifications").insert({
      recipient_profile_id: input.studentProfileId,
      report_id: input.reportId,
      event_type: "counseling_scheduled",
      title: "Jadwal Konseling Ditetapkan",
      body: messageText,
    });

    const wablasEnabled = await isWablasNotificationsEnabled();
    if (!wablasEnabled) {
      return;
    }

    const { data: studentProfile } = await admin
      .from("profiles")
      .select("phone_e164")
      .eq("id", input.studentProfileId)
      .maybeSingle();

    const phone = studentProfile?.phone_e164 as string | null | undefined;
    if (!phone) {
      return;
    }

    await admin.from("notification_outbox").upsert(
      {
        reference_id: `counseling_scheduled:${input.sessionId}:${Date.now()}`,
        event_type: "counseling_scheduled",
        report_id: input.reportId,
        recipient_phone_e164: phone,
        message_text: messageText,
        priority: 30,
        status: "pending",
      },
      { onConflict: "reference_id", ignoreDuplicates: true },
    );
  } catch (err) {
    console.error("[notifications] Enqueue counseling notification failed safely", {
      sessionId: input.sessionId,
      error: err instanceof Error ? err.message : "unknown_error",
    });
  }
}
