export const USER_ROLES = [
  "student",
  "counselor",
  "admin",
  "management",
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const REPORT_STATUSES = [
  "submitted",
  "reviewing",
  "accepted",
  "in_progress",
  "follow_up",
  "resolved",
  "closed",
  "rejected",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const URGENCY_LEVELS = ["low", "medium", "high", "critical"] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export const PARTY_ROLES = ["victim", "witness", "perpetrator", "other"] as const;
export type PartyRole = (typeof PARTY_ROLES)[number];

export const SCAN_STATUSES = [
  "pending",
  "scanning",
  "clean",
  "infected",
  "scan_failed",
] as const;
export type ScanStatus = (typeof SCAN_STATUSES)[number];

export const MESSAGE_SENDER_TYPES = [
  "student",
  "anonymous_reporter",
  "counselor",
  "system",
] as const;
export type MessageSenderType = (typeof MESSAGE_SENDER_TYPES)[number];

export const COUNSELING_MODES = ["in_person", "online"] as const;
export type CounselingMode = (typeof COUNSELING_MODES)[number];

export const SESSION_STATUSES = [
  "requested",
  "scheduled",
  "rescheduled",
  "completed",
  "cancelled",
  "no_show",
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const NOTIFICATION_EVENT_TYPES = [
  "new_report",
  "critical_report",
  "new_student_message",
  "counseling_scheduled",
  "follow_up_due",
] as const;
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];

export const OUTBOX_STATUSES = [
  "pending",
  "processing",
  "sent",
  "failed",
  "dead_letter",
] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface ApiMeta {
  requestId: string;
  pagination?: PaginationMeta;
}

export interface ApiSuccessResponse<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
  requestId: string;
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}
