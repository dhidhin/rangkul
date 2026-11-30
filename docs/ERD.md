# Entity Relationship Diagram (ERD) & Spesifikasi Database — Rangkul

**Database Engine:** PostgreSQL 15+ (Supabase Managed PostgreSQL)  
**Migrasi:** Versioned SQL migrations di `supabase/migrations/YYYYMMDDHHMMSS_<slug>.sql`  
**Prinsip Inti:** Pemisahan fisik antara **Identitas Pelapor**, **Data Kasus**, dan **Catatan Konseling Privat**.

---

## 1. Prinsip Desain Skema

1. **Pemisahan 3 Domain Data Sensitif:**
   - **Domain Identitas Pelapor:** Disimpan eksklusif di `report_identities` (`report_id UNIQUE`). Tabel `reports` **tidak memiliki** kolom `student_id` maupun `profile_id`. Untuk laporan anonim, tidak pernah ada baris di `report_identities`.
   - **Domain Data Kasus:** `reports`, `report_parties`, `report_attachments`, `case_assignments`, `case_notes`, `case_messages`, `case_status_history`.
   - **Domain Konseling Privat:** `counseling_records` terpisah dari `counseling_sessions` dan hanya dapat diakses oleh konselor pemilik sesi (atau konselor yang secara resmi menerima transfer kasus).
2. **Primary Key & Relasi:** Seluruh 22 tabel menggunakan `UUID` (`DEFAULT gen_random_uuid()`), foreign key eksplisit dengan aturan `ON DELETE` ketat (`RESTRICT`, `SET NULL`, atau `CASCADE` yang aman), serta constraint `CHECK` dan `UNIQUE`.
3. **Enkripsi Kolom Sensitif (`*_encrypted`):** Kolom bernilai sensitif tinggi dienkripsi di lapisan server aplikasi dengan **AES-256-GCM** dan disertai `encryption_key_id` untuk mendukung rotasi kunci tanpa downtime.
4. **Immutability Audit & Riwayat:** `case_status_history`, `notification_logs`, dan `audit_logs` bersifat *append-only* (diblokir `UPDATE`/`DELETE` melalui RLS dan trigger database).
5. **Privasi Anonim Tanpa Metadata Berlebih:** `anonymous_access` menyimpan hash token & recovery code, tanpa kolom IP address, User-Agent, atau device fingerprint.

---

## 2. Diagram ERD Lengkap (22 Tabel Utama)

```mermaid
erDiagram
    classes ||--o{ students : "has"
    classes ||--o{ reports : "optional_context"
    profiles ||--o| students : "links_student"
    profiles ||--o| teachers : "links_teacher"
    profiles ||--o{ consent_records : "grants"
    profiles ||--o{ notifications : "receives"
    profiles ||--o{ audit_logs : "performs"

    categories ||--o{ reports : "categorizes"
    reports ||--o| report_identities : "identified_reporter"
    students ||--o{ report_identities : "submits"
    reports ||--o| anonymous_access : "anonymous_token"
    reports ||--o{ report_parties : "involves"
    reports ||--o{ report_attachments : "has_evidence"
    reports ||--o{ case_assignments : "assigned_to"
    teachers ||--o{ case_assignments : "handles"
    reports ||--o{ case_notes : "has_internal_notes"
    teachers ||--o{ case_notes : "authors"
    reports ||--o{ case_messages : "has_chat"
    reports ||--o{ case_status_history : "tracks_status"
    reports ||--o{ counseling_sessions : "schedules"
    students ||--o{ counseling_sessions : "attends"
    teachers ||--o{ counseling_sessions : "conducts"
    counseling_sessions ||--o| counseling_records : "documents_privately"
    reports ||--o{ notification_outbox : "triggers"
    notification_outbox ||--o{ notification_logs : "records_attempts"

    profiles {
        uuid id PK
        user_role role
        text full_name
        text phone_e164
        boolean is_active
        timestamptz created_at
    }
    classes {
        uuid id PK
        text code UK
        text name
        smallint grade_level
        text academic_year
        boolean is_active
    }
    students {
        uuid id PK
        uuid profile_id FK
        uuid class_id FK
        text nisn UK
        text guardian_phone_encrypted
        boolean is_active
    }
    teachers {
        uuid id PK
        uuid profile_id FK
        text nip UK
        text whatsapp_phone_e164
        boolean is_counselor
        boolean is_on_duty
    }
    categories {
        uuid id PK
        text slug UK
        text name
        urgency_level default_urgency
        boolean is_active
    }
    reports {
        uuid id PK
        text report_number UK
        uuid category_id FK
        uuid reported_class_id FK
        boolean is_anonymous
        report_status status
        urgency_level urgency
        boolean is_emergency
        text title_encrypted
        text chronology_encrypted
        text location_encrypted
        timestamptz incident_at
        timestamptz first_responded_at
        timestamptz resolved_at
    }
    report_identities {
        uuid id PK
        uuid report_id FK
        uuid student_id FK
        uuid profile_id FK
        text reporter_contact_encrypted
    }
    report_parties {
        uuid id PK
        uuid report_id FK
        party_role party_role
        text name_encrypted
        text class_or_relation_encrypted
        text notes_encrypted
    }
    report_attachments {
        uuid id PK
        uuid report_id FK
        text storage_bucket
        text storage_object_path UK
        text original_filename_encrypted
        text mime_type
        bigint file_size_bytes
        text sha256_checksum
        scan_status scan_status
    }
    case_assignments {
        uuid id PK
        uuid report_id FK
        uuid counselor_teacher_id FK
        uuid assigned_by_profile_id FK
        boolean is_primary
        boolean is_active
    }
    case_notes {
        uuid id PK
        uuid report_id FK
        uuid author_teacher_id FK
        text content_encrypted
        text encryption_key_id
    }
    case_messages {
        uuid id PK
        uuid report_id FK
        message_sender_type sender_type
        uuid sender_profile_id FK
        text body_encrypted
        boolean is_read_by_counselor
        boolean is_read_by_reporter
    }
    case_status_history {
        uuid id PK
        uuid report_id FK
        report_status from_status
        report_status to_status
        urgency_level from_urgency
        urgency_level to_urgency
        uuid changed_by_profile_id FK
        text reason_encrypted
        timestamptz created_at
    }
    counseling_sessions {
        uuid id PK
        uuid report_id FK
        uuid student_id FK
        uuid counselor_teacher_id FK
        counseling_mode mode
        session_status status
        timestamptz scheduled_start_at
        timestamptz scheduled_end_at
        text location_or_link_encrypted
    }
    counseling_records {
        uuid id PK
        uuid session_id FK
        uuid counselor_teacher_id FK
        text assessment_encrypted
        text summary_encrypted
        text follow_up_plan_encrypted
        text risk_level
    }
    anonymous_access {
        uuid id PK
        uuid report_id FK
        text token_hash UK
        text recovery_code_hash
        integer token_version
        integer failed_attempts
        timestamptz locked_until
        timestamptz expires_at
        timestamptz revoked_at
    }
    consent_records {
        uuid id PK
        uuid profile_id FK
        uuid report_id FK
        text consent_type
        text policy_version
        boolean granted
        timestamptz granted_at
    }
    notifications {
        uuid id PK
        uuid recipient_profile_id FK
        uuid report_id FK
        notification_event_type event_type
        text title
        text body
        boolean is_read
    }
    notification_outbox {
        uuid id PK
        text reference_id UK
        notification_event_type event_type
        uuid report_id FK
        smallint priority
        outbox_status status
        smallint attempt_count
        timestamptz next_retry_at
    }
    notification_logs {
        uuid id PK
        uuid outbox_id FK
        text reference_id
        smallint attempt_number
        text provider_message_id
        integer http_status
        text status
        timestamptz created_at
    }
    system_settings {
        uuid id PK
        text key UK
        jsonb value
        boolean is_sensitive
        uuid updated_by_profile_id FK
    }
    audit_logs {
        uuid id PK
        uuid actor_profile_id FK
        user_role actor_role
        text action
        text resource_type
        uuid resource_id
        jsonb metadata
        timestamptz created_at
    }
```

---

## 3. PostgreSQL Enum Types

```sql
CREATE TYPE user_role AS ENUM ('student', 'counselor', 'admin', 'management');
CREATE TYPE report_status AS ENUM (
  'submitted', 'reviewing', 'accepted', 'in_progress',
  'follow_up', 'resolved', 'closed', 'rejected'
);
CREATE TYPE urgency_level AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE party_role AS ENUM ('victim', 'witness', 'perpetrator', 'other');
CREATE TYPE scan_status AS ENUM ('pending', 'scanning', 'clean', 'infected', 'scan_failed');
CREATE TYPE message_sender_type AS ENUM ('student', 'anonymous_reporter', 'counselor', 'system');
CREATE TYPE counseling_mode AS ENUM ('in_person', 'online');
CREATE TYPE session_status AS ENUM ('requested', 'scheduled', 'rescheduled', 'completed', 'cancelled', 'no_show');
CREATE TYPE notification_event_type AS ENUM (
  'new_report', 'critical_report', 'new_student_message',
  'counseling_scheduled', 'follow_up_due'
);
CREATE TYPE outbox_status AS ENUM ('pending', 'processing', 'sent', 'failed', 'dead_letter');
```

---

## 4. Spesifikasi Detail 22 Tabel

### 4.1 `profiles`
Menyimpan identitas dasar akun aplikasi yang terikat 1:1 dengan `auth.users(id)`.
- **Kolom:**
  - `id UUID PK REFERENCES auth.users(id) ON DELETE CASCADE`
  - `role user_role NOT NULL`
  - `full_name TEXT NOT NULL`
  - `phone_e164 TEXT NULL` (tervalidasi format `+62...`)
  - `avatar_url TEXT NULL`
  - `is_active BOOLEAN NOT NULL DEFAULT true`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_profiles_role_active (role, is_active)`.

### 4.2 `classes`
Master data kelas sekolah untuk referensi siswa dan agregasi statistik manajemen.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `code TEXT UNIQUE NOT NULL` (mis. `X-IPA-1`)
  - `name TEXT NOT NULL` (mis. `Kelas X IPA 1`)
  - `grade_level SMALLINT NOT NULL CHECK (grade_level BETWEEN 1 AND 12)`
  - `academic_year TEXT NOT NULL` (mis. `2026/2027`)
  - `is_active BOOLEAN NOT NULL DEFAULT true`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_classes_active_grade (is_active, grade_level)`.

### 4.3 `students`
Data master siswa yang terpisah dari akun login umum.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `profile_id UUID UNIQUE NULL REFERENCES profiles(id) ON DELETE SET NULL`
  - `class_id UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT`
  - `nisn TEXT UNIQUE NOT NULL`
  - `guardian_phone_encrypted TEXT NULL`
  - `encryption_key_id TEXT NULL`
  - `is_active BOOLEAN NOT NULL DEFAULT true`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_students_class_active (class_id, is_active)`, `idx_students_profile (profile_id)`.

### 4.4 `teachers`
Data master guru dan Guru BK (`is_counselor = true`).
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `profile_id UUID UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT`
  - `nip TEXT UNIQUE NULL`
  - `specialization TEXT NULL`
  - `whatsapp_phone_e164 TEXT NULL`
  - `is_counselor BOOLEAN NOT NULL DEFAULT false`
  - `is_on_duty BOOLEAN NOT NULL DEFAULT false`
  - `is_active BOOLEAN NOT NULL DEFAULT true`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_teachers_counselor_duty (is_counselor, is_on_duty, is_active)`.

### 4.5 `categories`
Kategori pengaduan yang dikelola Admin.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `slug TEXT UNIQUE NOT NULL`
  - `name TEXT NOT NULL`
  - `description TEXT NOT NULL`
  - `default_urgency urgency_level NOT NULL DEFAULT 'medium'`
  - `display_order SMALLINT NOT NULL DEFAULT 0`
  - `is_active BOOLEAN NOT NULL DEFAULT true`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_categories_active_order (is_active, display_order)`.

### 4.6 `reports`
Inti data kasus. **Sengaja tidak memiliki `profile_id` atau `student_id` pelapor** demi isolasi identitas.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_number TEXT UNIQUE NOT NULL` (pola `^RNK-[0-9]{6}-[A-Z2-9]{6}$`)
  - `category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`
  - `reported_class_id UUID NULL REFERENCES classes(id) ON DELETE SET NULL` (konteks lokasi/kelas kejadian untuk statistik agregat)
  - `is_anonymous BOOLEAN NOT NULL`
  - `status report_status NOT NULL DEFAULT 'submitted'`
  - `urgency urgency_level NOT NULL DEFAULT 'medium'`
  - `is_emergency BOOLEAN NOT NULL DEFAULT false`
  - `title_encrypted TEXT NOT NULL`
  - `chronology_encrypted TEXT NOT NULL`
  - `location_encrypted TEXT NOT NULL`
  - `resolution_summary_encrypted TEXT NULL`
  - `encryption_key_id TEXT NOT NULL`
  - `incident_at TIMESTAMPTZ NOT NULL`
  - `first_responded_at TIMESTAMPTZ NULL`
  - `follow_up_due_at TIMESTAMPTZ NULL`
  - `resolved_at TIMESTAMPTZ NULL`
  - `closed_at TIMESTAMPTZ NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraint Penting:** `CHECK (NOT is_emergency OR urgency = 'critical')` atau otomatis dipromosikan menjadi `critical` saat `is_emergency = true`.
- **Indeks:** `idx_reports_status_urgency_created (status, urgency, created_at DESC)`, `idx_reports_category_created (category_id, created_at DESC)`, `idx_reports_class_created (reported_class_id, created_at DESC)`.

### 4.7 `report_identities`
Menyimpan identitas pelapor **hanya** untuk laporan teridentifikasi (`is_anonymous = false`).
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID UNIQUE NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT`
  - `profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT`
  - `reporter_contact_encrypted TEXT NULL`
  - `encryption_key_id TEXT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Trigger Integritas:** Memastikan `reports.is_anonymous = false` sebelum baris boleh dimasukkan.
- **Indeks:** `idx_report_identities_profile (profile_id)`, `idx_report_identities_student (student_id)`.

### 4.8 `report_parties`
Pihak terkait dalam kejadian (korban, saksi, terduga pelaku).
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `party_role party_role NOT NULL`
  - `name_encrypted TEXT NOT NULL`
  - `class_or_relation_encrypted TEXT NULL`
  - `notes_encrypted TEXT NULL`
  - `encryption_key_id TEXT NOT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_report_parties_report (report_id)`.

### 4.9 `report_attachments`
Metadata file bukti yang disimpan di Private Storage `report-evidence`.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `uploaded_by_profile_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL` (`NULL` untuk pelapor anonim)
  - `storage_bucket TEXT NOT NULL DEFAULT 'report-evidence'`
  - `storage_object_path TEXT UNIQUE NOT NULL` (`<report_id>/<uuid>.<ext>`)
  - `original_filename_encrypted TEXT NOT NULL`
  - `encryption_key_id TEXT NOT NULL`
  - `mime_type TEXT NOT NULL`
  - `file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760)`
  - `sha256_checksum TEXT NOT NULL`
  - `scan_status scan_status NOT NULL DEFAULT 'pending'`
  - `scanned_at TIMESTAMPTZ NULL`
  - `scan_detail TEXT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_report_attachments_report_scan (report_id, scan_status)`.

### 4.10 `case_assignments`
Penugasan kasus ke Guru BK, mendukung satu penanggung jawab utama aktif dan konselor pendamping.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `counselor_teacher_id UUID NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT`
  - `assigned_by_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT`
  - `is_primary BOOLEAN NOT NULL DEFAULT true`
  - `is_active BOOLEAN NOT NULL DEFAULT true`
  - `assigned_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `unassigned_at TIMESTAMPTZ NULL`
- **Partial Unique Index:** `uq_case_assignments_primary_active ON case_assignments(report_id) WHERE is_primary = true AND is_active = true`.
- **Indeks:** `idx_case_assignments_counselor_active (counselor_teacher_id, is_active)`.

### 4.11 `case_notes`
Catatan internal penanganan kasus oleh Guru BK. Tidak pernah terlihat oleh siswa maupun Admin.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `author_teacher_id UUID NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT`
  - `content_encrypted TEXT NOT NULL`
  - `encryption_key_id TEXT NOT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_case_notes_report_created (report_id, created_at DESC)`.

### 4.12 `case_messages`
Pesan rahasia dua arah antara pelapor (siswa atau anonim) dan Guru BK.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `sender_type message_sender_type NOT NULL`
  - `sender_profile_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL` (`NULL` bila `sender_type = 'anonymous_reporter'`)
  - `body_encrypted TEXT NOT NULL`
  - `encryption_key_id TEXT NOT NULL`
  - `is_read_by_counselor BOOLEAN NOT NULL DEFAULT false`
  - `is_read_by_reporter BOOLEAN NOT NULL DEFAULT false`
  - `read_at TIMESTAMPTZ NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraint:** `(sender_type = 'anonymous_reporter' AND sender_profile_id IS NULL) OR (sender_type <> 'anonymous_reporter')`.
- **Indeks:** `idx_case_messages_report_created (report_id, created_at ASC)`.

### 4.13 `case_status_history`
Jejak perubahan status dan urgensi kasus yang bersifat *append-only*.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `from_status report_status NULL`
  - `to_status report_status NOT NULL`
  - `from_urgency urgency_level NULL`
  - `to_urgency urgency_level NULL`
  - `changed_by_profile_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL`
  - `reason_encrypted TEXT NULL`
  - `encryption_key_id TEXT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_case_status_history_report_created (report_id, created_at ASC)`.

### 4.14 `counseling_sessions`
Jadwal sesi konseling siswa bersama Guru BK.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID NULL REFERENCES reports(id) ON DELETE SET NULL`
  - `student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT`
  - `counselor_teacher_id UUID NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT`
  - `mode counseling_mode NOT NULL`
  - `status session_status NOT NULL DEFAULT 'requested'`
  - `scheduled_start_at TIMESTAMPTZ NOT NULL`
  - `scheduled_end_at TIMESTAMPTZ NOT NULL`
  - `location_or_link_encrypted TEXT NOT NULL`
  - `topic_encrypted TEXT NULL`
  - `encryption_key_id TEXT NOT NULL`
  - `created_by_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraint:** `CHECK (scheduled_end_at > scheduled_start_at)`.
- **Indeks:** `idx_counseling_sessions_student (student_id, scheduled_start_at DESC)`, `idx_counseling_sessions_counselor (counselor_teacher_id, scheduled_start_at ASC)`.

### 4.15 `counseling_records`
Catatan konseling privat pasca-sesi. Dipisahkan ketat dari `reports` dan `case_notes`.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `session_id UUID UNIQUE NOT NULL REFERENCES counseling_sessions(id) ON DELETE CASCADE`
  - `counselor_teacher_id UUID NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT`
  - `assessment_encrypted TEXT NOT NULL`
  - `summary_encrypted TEXT NOT NULL`
  - `follow_up_plan_encrypted TEXT NULL`
  - `risk_level urgency_level NOT NULL DEFAULT 'low'`
  - `encryption_key_id TEXT NOT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_counseling_records_counselor (counselor_teacher_id, created_at DESC)`.

### 4.16 `anonymous_access`
Kredensial pelacakan laporan anonim. **Tidak menyimpan IP address, User-Agent, ataupun sidik jari perangkat.**
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `report_id UUID UNIQUE NOT NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `token_hash TEXT UNIQUE NOT NULL`
  - `recovery_code_hash TEXT NOT NULL`
  - `token_version INTEGER NOT NULL DEFAULT 1`
  - `failed_attempts INTEGER NOT NULL DEFAULT 0`
  - `locked_until TIMESTAMPTZ NULL`
  - `expires_at TIMESTAMPTZ NOT NULL`
  - `revoked_at TIMESTAMPTZ NULL`
  - `last_accessed_at TIMESTAMPTZ NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_anonymous_access_token_hash (token_hash)`, `idx_anonymous_access_expires (expires_at)`.

### 4.17 `consent_records`
Rekam persetujuan privasi & pemrosesan data sesuai prinsip UU PDP.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `profile_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL`
  - `report_id UUID NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `consent_type TEXT NOT NULL` (`report_submission`, `counseling_service`, `whatsapp_notification`)
  - `policy_version TEXT NOT NULL`
  - `granted BOOLEAN NOT NULL`
  - `granted_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_consent_records_profile (profile_id)`, `idx_consent_records_report (report_id)`.

### 4.18 `notifications`
Notifikasi in-app untuk pengguna terautentikasi.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `recipient_profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
  - `report_id UUID NULL REFERENCES reports(id) ON DELETE CASCADE`
  - `event_type notification_event_type NOT NULL`
  - `title TEXT NOT NULL`
  - `body TEXT NOT NULL`
  - `is_read BOOLEAN NOT NULL DEFAULT false`
  - `read_at TIMESTAMPTZ NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_notifications_recipient_unread (recipient_profile_id, is_read, created_at DESC)`.

### 4.19 `notification_outbox`
Antrean transaksional untuk pengiriman WhatsApp via Wablas API v2.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `reference_id TEXT UNIQUE NOT NULL`
  - `event_type notification_event_type NOT NULL`
  - `report_id UUID NULL REFERENCES reports(id) ON DELETE SET NULL`
  - `recipient_phone_e164 TEXT NOT NULL`
  - `message_text TEXT NOT NULL` (sudah teredaksi, bebas PII/kronologi)
  - `priority SMALLINT NOT NULL DEFAULT 10` (`100` = critical)
  - `status outbox_status NOT NULL DEFAULT 'pending'`
  - `attempt_count SMALLINT NOT NULL DEFAULT 0`
  - `max_attempts SMALLINT NOT NULL DEFAULT 5`
  - `next_retry_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `locked_at TIMESTAMPTZ NULL`
  - `last_error TEXT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Partial Index:** `idx_outbox_dispatch ON notification_outbox (priority DESC, next_retry_at ASC) WHERE status IN ('pending', 'failed')`.

### 4.20 `notification_logs`
Rekam permanen setiap percobaan pengiriman & pembaruan webhook Wablas (*append-only*).
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `outbox_id UUID NULL REFERENCES notification_outbox(id) ON DELETE SET NULL`
  - `reference_id TEXT NOT NULL`
  - `attempt_number SMALLINT NOT NULL`
  - `provider_message_id TEXT NULL`
  - `http_status INTEGER NULL`
  - `status TEXT NOT NULL` (`sent`, `delivered`, `read`, `failed`, `rejected`)
  - `provider_payload JSONB NULL` (disanitasi dari nomor/isi sensitif bila perlu)
  - `error_message TEXT NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_notification_logs_outbox (outbox_id, attempt_number)`, `idx_notification_logs_provider_id (provider_message_id)`.

### 4.21 `system_settings`
Konfigurasi dinamis sistem yang dikelola Admin (tidak pernah menyimpan secret Wablas atau kunci enkripsi).
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `key TEXT UNIQUE NOT NULL`
  - `value JSONB NOT NULL`
  - `description TEXT NOT NULL`
  - `is_sensitive BOOLEAN NOT NULL DEFAULT false`
  - `updated_by_profile_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

### 4.22 `audit_logs`
Log audit teknis & keamanan (*append-only*) untuk seluruh aktivitas krusial tanpa mencatat isi laporan maupun token anonim.
- **Kolom:**
  - `id UUID PK DEFAULT gen_random_uuid()`
  - `actor_profile_id UUID NULL REFERENCES profiles(id) ON DELETE SET NULL`
  - `actor_role user_role NULL`
  - `action TEXT NOT NULL` (mis. `REPORT_STATUS_CHANGED`, `ATTACHMENT_SIGNED_URL_ISSUED`, `ADMIN_USER_ROLE_UPDATED`)
  - `resource_type TEXT NOT NULL`
  - `resource_id UUID NULL`
  - `metadata JSONB NOT NULL DEFAULT '{}'::jsonb`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indeks:** `idx_audit_logs_created (created_at DESC)`, `idx_audit_logs_action_resource (action, resource_type, created_at DESC)`.

---

## 5. Trigger & Fungsi Database Pendukung

1. `set_updated_at()`: Trigger `BEFORE UPDATE` untuk seluruh tabel yang memiliki kolom `updated_at`.
2. `prevent_mutation_append_only()`: Trigger `BEFORE UPDATE OR DELETE` pada `case_status_history`, `notification_logs`, dan `audit_logs` yang melempar exception agar catatan historis tidak dapat diubah atau dihapus.
3. `enforce_report_identity_non_anonymous()`: Trigger `BEFORE INSERT` pada `report_identities` untuk memastikan baris `reports` terkait memiliki `is_anonymous = false`.
4. `current_app_role()` & `current_teacher_id()` & `current_student_id()`: Helper `STABLE SECURITY DEFINER` PostgreSQL untuk evaluasi kebijakan RLS yang cepat dan konsisten.
5. RPC Agregasi Manajemen (`get_management_overview`, `get_management_category_stats`, `get_management_class_stats`, `get_management_trends`, `get_management_sla_metrics`): `SECURITY DEFINER` dengan validasi `current_app_role() = 'management'` dan mekanisme *k-anonymity* (`HAVING COUNT(*) >= 3` atau penggabungan otomatis ke bucket `Lainnya (< 3)`).
