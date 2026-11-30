# Technical Design Document — Rangkul

**Versi Dokumen:** 1.0.0  
**Stack Utama:** Next.js (App Router, TypeScript strict), Tailwind CSS, shadcn/ui, Supabase (PostgreSQL, Auth, Storage, Realtime, Edge Functions), Wablas API v2, Vercel.

---

## 1. Arsitektur Sistem Tingkat Tinggi

```mermaid
flowchart TB
    subgraph Client["Browser Client (Mobile-First)"]
        Pub["Portal Publik & Pelapor Anonim"]
        Stu["Portal Siswa (Auth)"]
        Csl["Workspace Guru BK (Auth)"]
        Adm["Konsol Admin (Auth)"]
        Mgt["Dashboard Manajemen (Auth)"]
    end

    subgraph Vercel["Next.js App Router on Vercel"]
        MW["Middleware (RBAC & Security Headers)"]
        RSC["Server Components & Server Actions"]
        API["Route Handlers (/api/*)"]
        Crypto["AES-256-GCM & HMAC-SHA256 Module"]
        RL["Rate Limiter & Zod Validators"]
    end

    subgraph Supabase["Supabase Platform"]
        Auth["Supabase Auth (JWT + SSR Cookies)"]
        PG["PostgreSQL + RLS + k-Anonymity RPCs"]
        Storage["Private Bucket: report-evidence"]
        RT["Supabase Realtime (Auth Channels)"]
        Cron["pg_cron Scheduler"]
        EF["Supabase Edge Functions"]
    end

    subgraph External["External Services"]
        Wablas["Wablas WhatsApp API v2"]
        Scanner["Malware Scan Engine / ClamAV API"]
    end

    Pub --> MW
    Stu --> MW
    Csl --> MW
    Adm --> MW
    Mgt --> MW

    MW --> RSC
    MW --> API
    API --> RL --> Crypto
    RSC --> Auth
    API --> Auth
    API --> PG
    RSC --> PG
    Csl <-->|"Authenticated Realtime"| RT
    Stu <-->|"Authenticated Realtime"| RT
    Pub <-->|"Signed Cookie Smart Polling"| API
    API -->|"Upload & 60s Signed URL"| Storage
    API -->|"Trigger Critical / Scan"| EF
    Cron -->|"Every 1 min"| EF
    EF --> PG
    EF --> Storage
    EF -->|"POST /api/v2/send-message"| Wablas
    Wablas -->|"Delivery Webhook"| EF
    EF --> Scanner
```

---

## 2. Pemilihan & Standar Versi Dependency

Seluruh dependency dikunci pada versi LTS/stabil yang kompatibel saat implementasi (Milestone 1):
- **Framework:** Next.js 15+ (App Router), React 19, TypeScript `5.x` (`"strict": true`, `"noUncheckedIndexedAccess": true`).
- **UI & Styling:** Tailwind CSS `v4` (atau `v3.4` bila stabil dengan shadcn/ui CLI saat inisialisasi), `shadcn/ui`, `lucide-react`, font `Inter` via `next/font/google`.
- **Validasi & Form:** `zod`, `react-hook-form`, `@hookform/resolvers`.
- **Supabase SDK:** `@supabase/supabase-js`, `@supabase/ssr`.
- **Media & Keamanan Server:** `sharp` (untuk strip EXIF gambar secara deterministik sebelum unggah ke storage) + `file-type` (verifikasi magic bytes) + `server-only` (penjaga modul sensitif).
- **Testing:** `vitest`, `@testing-library/react`, `@playwright/test`.

---

## 3. Struktur Direktori Proyek (Target)

```text
rangkul/
├── docs/                           # Dokumentasi arsitektur & spesifikasi
├── supabase/
│   ├── migrations/                 # Versioned SQL migrations (YYYYMMDDHHMMSS_*.sql)
│   ├── seed.sql                    # Seed awal kategori & system_settings non-PII
│   └── functions/                  # Supabase Edge Functions (Deno)
│       ├── process-notification-outbox/
│       ├── dispatch-critical-alert/
│       ├── wablas-webhook/
│       └── scan-attachment/
├── src/
│   ├── app/
│   │   ├── (public)/               # Landing, buat laporan anonim, lacak/chat anonim, info perlindungan
│   │   ├── (auth)/                 # Login & reset kata sandi
│   │   ├── (student)/student/      # Dashboard, buat laporan, jadwal konseling, detail kasus
│   │   ├── (counselor)/counselor/  # Triase kasus, chat, catatan penanganan, konseling privat
│   │   ├── (admin)/admin/          # Siswa, guru, kelas, kategori, akun, Wablas, audit log
│   │   ├── (management)/management/# Statistik agregat & export laporan
│   │   └── api/                    # REST Route Handlers tervalidasi
│   ├── components/
│   │   ├── ui/                     # Komponen shadcn/ui terstandar
│   │   ├── shared/                 # QuickExitButton, EmptyState, Skeleton, StatusBadge
│   │   └── [role]/                 # Komponen spesifik role
│   └── lib/
│       ├── supabase/               # client.ts, server.ts, admin.ts (server-only!)
│       ├── crypto/                 # field-encryption.ts, anonymous-token.ts
│       ├── security/               # rate-limit.ts, csrf.ts, file-validator.ts, audit.ts
│       ├── workflows/              # case-state-machine.ts, urgency.ts
│       ├── wablas/                 # message-templates.ts, redaction.ts
│       └── validations/            # Skema Zod bersama & API
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

---

## 4. Desain Aliran Teknis Kunci

### 4.1 Pemisahan Client Supabase & `service_role`
- `src/lib/supabase/client.ts`: Browser client dengan `NEXT_PUBLIC_SUPABASE_ANON_KEY`, tunduk sepenuhnya pada RLS.
- `src/lib/supabase/server.ts`: Server SSR client berbasis cookie `@supabase/ssr`, membawa JWT pengguna dan tetap tunduk pada RLS.
- `src/lib/supabase/admin.ts`: Memakai `SUPABASE_SERVICE_ROLE_KEY` dan mengimpor `import 'server-only'`. **Hanya boleh dipanggil** untuk alur yang secara sah tidak memiliki user JWT atau memerlukan operasi lintas-tabel terkontrol (mis. pembuatan laporan anonim, verifikasi hash token anonim, pencatatan audit log, atau sinkronisasi outbox), setelah melewati pengecekan otorisasi eksplisit di Route Handler.

### 4.2 Enkripsi Field Sensitif (Application-Layer AES-256-GCM)
Kolom teks sensitif (`title_encrypted`, `chronology_encrypted`, `location_encrypted`, `resolution_summary_encrypted`, `reporter_contact_encrypted`, `name_encrypted`, `content_encrypted`, `body_encrypted`, `assessment_encrypted`, `summary_encrypted`, `follow_up_plan_encrypted`, `location_or_link_encrypted`, `guardian_phone_encrypted`, `original_filename_encrypted`) dienkripsi sebelum disimpan dan didekripsi hanya pada server saat pengguna berwenang memintanya.

- **Format Ciphertext:** `v1:<key_id>:<iv_12B_b64url>:<auth_tag_16B_b64url>:<ciphertext_b64url>`
- **Manajemen Kunci:** Menggunakan `FIELD_ENCRYPTION_KEYS_JSON` (peta `{ "k1": "<base64-32-bytes>" }`) dan `ACTIVE_ENCRYPTION_KEY_ID` di server environment. Mendukung rotasi kunci dengan tetap bisa mendekripsi data lama berdasar `encryption_key_id`.

### 4.3 Alur Pengaduan & Chat Anonim
1. **Pembuatan Laporan (`POST /api/anonymous/reports`):**
   - Validasi input via Zod + sanitasi teks + verifikasi persetujuan (`consent_records`).
   - Generate `report_number` unik: `RNK-YYYYMM-<6 karakter acak kriptografis non-ambiguous>`.
   - Generate `access_token` (32 byte random `crypto.randomBytes`, format Base64URL) dan `recovery_code` (16 byte random, format 128-bit hex `XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX`).
   - Hitung `token_hash = HMAC-SHA256(ANONYMOUS_TOKEN_PEPPER, access_token)` dan `recovery_code_hash = HMAC-SHA256(ANONYMOUS_TOKEN_PEPPER, normalized_recovery_code)`.
   - Dalam satu transaksi logis: simpan `reports` (`is_anonymous = true`), `report_parties`, `anonymous_access`, `case_status_history` (`submitted`), dan entri `notification_outbox`. **Tidak menyentuh `report_identities` maupun mencatat IP/User-Agent.**
   - Kembalikan `report_number`, `access_token`, dan `recovery_code` **hanya satu kali** dalam respons HTTP `201`.
2. **Pembukaan Sesi Pelacakan (`POST /api/anonymous/session`):**
   - Terima `report_number` + `access_token`.
   - Rate limit bertingkat + lockout di `anonymous_access` (`failed_attempts >= 5` → kunci 15 menit; `>= 10` → kunci 1 jam).
   - Bandingkan hash menggunakan `crypto.timingSafeEqual`.
   - Jika valid dan belum `revoked_at` / belum `expires_at`, terbitkan cookie `rangkul_anon_session` (`HttpOnly; Secure; SameSite=Strict; Path=/api/anonymous`, TTL 2 jam) yang ditandatangani `HMAC-SHA256(ANONYMOUS_SESSION_SECRET, payload)` berisi `{ reportId, tokenVersion, exp }`.
3. **Pemulihan Token (`POST /api/anonymous/recover`):**
   - Terima `report_number` + `recovery_code`.
   - Jika cocok, naikkan `token_version = token_version + 1` (otomatis membatalkan seluruh sesi lama), generate `access_token` dan `recovery_code` baru, simpan hash baru, dan tampilkan satu kali.
4. **Chat Real-Time vs Smart Polling:**
   - **Siswa Teridentifikasi & Guru BK:** Menggunakan **Supabase Realtime** (`postgres_changes` pada `case_messages` yang difilter `report_id`) dengan otorisasi RLS JWT bawaan.
   - **Pelapor Anonim:** Menggunakan **cursor-based smart polling** (`GET /api/anonymous/messages?after=<timestamp>`) setiap 4 detik saat tab aktif (`document.visibilityState === 'visible'`) melalui Route Handler terotentikasi cookie `rangkul_anon_session`. Pola ini dipilih agar tidak menerbitkan JWT Supabase ke browser anonim dan aman di lingkungan serverless Vercel (tidak menahan koneksi SSE/WebSocket).

### 4.4 Alur Upload Bukti, Sanitasi & Malware Scanning
1. File diterima Route Handler (`multipart/form-data`), dibatasi maksimal **10 MB/file** dan **5 file/laporan**.
2. Validasi **magic bytes** buffer file terhadap allowlist MIME:
   - Gambar: `image/jpeg`, `image/png`, `image/webp` → diproses ulang dengan `sharp` untuk menghapus seluruh metadata EXIF/GPS/kamera sebelum disimpan.
   - Dokumen: `application/pdf` → verifikasi header `%PDF-` dan blokir JavaScript/embedded launch action bila terdeteksi.
   - Audio: `audio/mpeg`, `audio/mp4`, `audio/wav`.
3. File diunggah ke private bucket `report-evidence` dengan nama object UUID acak (`<report_id>/<uuid>.<ext>`), dan dicatat di `report_attachments` dengan `scan_status = 'pending'`.
4. Memanggil Edge Function `scan-attachment` secara asinkron.
   - Jika bersih → `scan_status = 'clean'`.
   - Jika terinfeksi → `scan_status = 'infected'`, hapus object dari Storage, catat insiden ke `audit_logs`.
   - **Fail-Closed:** Endpoint `signed-url` menolak menerbitkan URL apabila `scan_status !== 'clean'`. Signed URL hanya berlaku **60 detik**.

### 4.5 Integrasi Wablas WhatsApp API v2 & Jalur Darurat
- **Credential:** `WABLAS_TOKEN` dan `WABLAS_SECRET_KEY` disimpan eksklusif di **Supabase Secrets** dan hanya dibaca oleh Supabase Edge Functions. (Jika Admin melakukan test ping dari Next.js, Next.js memanggil Edge Function terotentikasi tanpa pernah menerima secret Wablas).
- **Endpoint Pengiriman:**
  `POST https://wablas.com/api/v2/send-message`  
  Header: `Authorization: ${WABLAS_TOKEN}.${WABLAS_SECRET_KEY}` (sesuai spesifikasi otorisasi Wablas v2) dan `Content-Type: application/json`.
- **Pola Outbox & Exponential Backoff:**
  1. Setiap event notifikasi menulis baris ke `notification_outbox` dengan `reference_id` unik idempoten.
  2. `pg_cron` memicu `process-notification-outbox` setiap 1 menit (atau dipicu langsung untuk event mendesak).
  3. Worker mengklaim batch hingga 20 item menggunakan `FOR UPDATE SKIP LOCKED` agar aman terhadap eksekusi konkuren.
  4. Kegagalan memicu backoff eksponensial: percobaan ke-$n$ menunggu `min(60 * 2^(n-1), 960)` detik + jitter acak (1m, 2m, 4m, 8m, 16m). Setelah `attempt_count >= 5`, status berubah menjadi `dead_letter`.
  5. Setiap percobaan tercatat di `notification_logs`. Webhook dari Wablas (`wablas-webhook`) memperbarui status `delivered` / `read` / `failed`.
- **Jalur Darurat (`critical`):**
  Saat laporan berurgensi `critical` atau `is_emergency = true`, server langsung memicu Edge Function `dispatch-critical-alert` secara non-blocking dan juga tetap memasukkan entri `priority = 100` ke `notification_outbox` sebagai cadangan reliabilitas.
- **Redaksi Pesan:**
  Contoh payload yang diizinkan:
  > *[Rangkul - Peringatan Kritis]* Laporan baru nomor `RNK-202611-A7K9M2` kategori **Kekerasan Fisik** (Urgensi: **KRITIS**) menunggu penanganan segera. Silakan buka Workspace Guru BK untuk meninjau detail.
  *(Tanpa nama siswa, kelas spesifik, kronologi, atau lampiran).*

### 4.6 Statistik Manajemen (*k-Anonymity* RPC)
Dashboard Manajemen tidak melakukan query langsung ke `reports`. Seluruh data agregat diambil melalui fungsi PostgreSQL `SECURITY DEFINER` yang memverifikasi `current_app_role() = 'management'`. Untuk `get_management_class_stats`, kelas dengan total laporan `< 3` pada rentang filter otomatis digabungkan ke baris agregat `"Kelas Lainnya (< 3 laporan)"` sehingga tidak memungkinkan identifikasi korban atau pelapor.

---

## 5. Observability & Error Handling

- Setiap request API menerima `x-request-id` (UUID) yang disertakan pada respons error JSON dan structured log server.
- Logger aplikasi menerapkan **redaction middleware** untuk menghapus kunci seperti `token`, `access_token`, `recovery_code`, `password`, `chronology`, `phone`, `authorization`, serta menolak pencatatan IP pada seluruh rute `/api/anonymous/*`.
- Kegagalan layanan sekunder (Wablas, Malware Scanner sementara unavailable) diisolasi agar alur inti pelaporan siswa tetap sukses dan tersimpan utuh di PostgreSQL.
