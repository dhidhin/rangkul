import type {
  CounselingMode,
  MessageSenderType,
  NotificationEventType,
  OutboxStatus,
  PartyRole,
  ReportStatus,
  ScanStatus,
  SessionStatus,
  UrgencyLevel,
  UserRole,
} from "@/types/domain";

export interface ProfileRow {
  id: string;
  role: UserRole;
  full_name: string;
  phone_e164: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClassRow {
  id: string;
  code: string;
  name: string;
  grade_level: number;
  academic_year: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudentRow {
  id: string;
  profile_id: string | null;
  class_id: string;
  nisn: string;
  guardian_phone_encrypted: string | null;
  encryption_key_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TeacherRow {
  id: string;
  profile_id: string;
  nip: string | null;
  specialization: string | null;
  whatsapp_phone_e164: string | null;
  is_counselor: boolean;
  is_on_duty: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  default_urgency: UrgencyLevel;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReportRow {
  id: string;
  report_number: string;
  category_id: string;
  reported_class_id: string | null;
  is_anonymous: boolean;
  status: ReportStatus;
  urgency: UrgencyLevel;
  is_emergency: boolean;
  title_encrypted: string;
  chronology_encrypted: string;
  location_encrypted: string;
  resolution_summary_encrypted: string | null;
  encryption_key_id: string;
  incident_at: string;
  first_responded_at: string | null;
  follow_up_due_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReportIdentityRow {
  id: string;
  report_id: string;
  student_id: string;
  profile_id: string;
  reporter_contact_encrypted: string | null;
  encryption_key_id: string | null;
  created_at: string;
}

export interface ReportPartyRow {
  id: string;
  report_id: string;
  party_role: PartyRole;
  name_encrypted: string;
  class_or_relation_encrypted: string | null;
  notes_encrypted: string | null;
  encryption_key_id: string;
  created_at: string;
  updated_at: string;
}

export interface ReportAttachmentRow {
  id: string;
  report_id: string;
  uploaded_by_profile_id: string | null;
  storage_bucket: "report-evidence";
  storage_object_path: string;
  original_filename_encrypted: string;
  encryption_key_id: string;
  mime_type: string;
  file_size_bytes: number;
  sha256_checksum: string;
  scan_status: ScanStatus;
  scanned_at: string | null;
  scan_detail: string | null;
  created_at: string;
}

export interface CaseAssignmentRow {
  id: string;
  report_id: string;
  counselor_teacher_id: string;
  assigned_by_profile_id: string;
  is_primary: boolean;
  is_active: boolean;
  assigned_at: string;
  unassigned_at: string | null;
}

export interface CaseNoteRow {
  id: string;
  report_id: string;
  author_teacher_id: string;
  content_encrypted: string;
  encryption_key_id: string;
  created_at: string;
  updated_at: string;
}

export interface CaseMessageRow {
  id: string;
  report_id: string;
  sender_type: MessageSenderType;
  sender_profile_id: string | null;
  body_encrypted: string;
  encryption_key_id: string;
  is_read_by_counselor: boolean;
  is_read_by_reporter: boolean;
  read_at: string | null;
  created_at: string;
}

export interface CaseStatusHistoryRow {
  id: string;
  report_id: string;
  from_status: ReportStatus | null;
  to_status: ReportStatus;
  from_urgency: UrgencyLevel | null;
  to_urgency: UrgencyLevel | null;
  changed_by_profile_id: string | null;
  reason_encrypted: string | null;
  encryption_key_id: string | null;
  created_at: string;
}

export interface CounselingSessionRow {
  id: string;
  report_id: string | null;
  student_id: string;
  counselor_teacher_id: string;
  mode: CounselingMode;
  status: SessionStatus;
  scheduled_start_at: string;
  scheduled_end_at: string;
  location_or_link_encrypted: string;
  topic_encrypted: string | null;
  encryption_key_id: string;
  created_by_profile_id: string;
  created_at: string;
  updated_at: string;
}

export interface CounselingRecordRow {
  id: string;
  session_id: string;
  counselor_teacher_id: string;
  assessment_encrypted: string;
  summary_encrypted: string;
  follow_up_plan_encrypted: string | null;
  risk_level: UrgencyLevel;
  encryption_key_id: string;
  created_at: string;
  updated_at: string;
}

export interface AnonymousAccessRow {
  id: string;
  report_id: string;
  token_hash: string;
  recovery_code_hash: string;
  token_version: number;
  failed_attempts: number;
  locked_until: string | null;
  expires_at: string;
  revoked_at: string | null;
  last_accessed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConsentRecordRow {
  id: string;
  profile_id: string | null;
  report_id: string | null;
  consent_type: "report_submission" | "counseling_service" | "whatsapp_notification";
  policy_version: string;
  granted: boolean;
  granted_at: string;
}

export interface NotificationRow {
  id: string;
  recipient_profile_id: string;
  report_id: string | null;
  event_type: NotificationEventType;
  title: string;
  body: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationOutboxRow {
  id: string;
  reference_id: string;
  event_type: NotificationEventType;
  report_id: string | null;
  recipient_phone_e164: string;
  message_text: string;
  priority: number;
  status: OutboxStatus;
  attempt_count: number;
  max_attempts: number;
  next_retry_at: string;
  locked_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationLogRow {
  id: string;
  outbox_id: string | null;
  reference_id: string;
  attempt_number: number;
  provider_message_id: string | null;
  http_status: number | null;
  status: "sent" | "delivered" | "read" | "failed" | "rejected";
  provider_payload: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
}

export interface SystemSettingRow {
  id: string;
  key: string;
  value: unknown;
  description: string;
  is_sensitive: boolean;
  updated_by_profile_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRow {
  id: string;
  actor_profile_id: string | null;
  actor_role: UserRole | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ManagementOverviewStats {
  total_reports: number;
  open_reports: number;
  resolved_reports: number;
  critical_reports: number;
  avg_first_response_minutes: number | null;
  avg_resolution_hours: number | null;
}

export interface ManagementCategoryStat {
  category_id: string;
  category_name: string;
  total_count: number;
  resolved_count: number;
  critical_count: number;
}

export interface ManagementClassStat {
  class_label: string;
  grade_level: number | null;
  total_count: number;
  is_suppressed: boolean;
}

export interface ManagementTrendStat {
  period_start: string;
  submitted_count: number;
  resolved_count: number;
}

export interface ManagementSlaStat {
  urgency: UrgencyLevel;
  sla_target_minutes: number;
  total_reports: number;
  responded_reports: number;
  within_sla_count: number;
  avg_response_minutes: number | null;
}
