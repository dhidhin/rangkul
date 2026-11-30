# API & Edge Functions Specification — Rangkul

**Versi:** 1.0.0  
**Base URL Web API:** `/api/*` (Next.js App Router Route Handlers)  
**Base URL Edge Functions:** `<SUPABASE_URL>/functions/v1/*`

---

## 1. Konvensi Umum

### 1.1 Format Respons Standar
- **Sukses:**
```json
{
  "data": {},
  "meta": {
    "requestId": "uuid",
    "pagination": { "page": 1, "limit": 20, "total": 42 }
  }
}
```
- **Error:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Deskripsi ramah pengguna dalam Bahasa Indonesia.",
    "details": {},
    "requestId": "uuid"
  }
}
```

### 1.2 Mekanisme Autentikasi
1. **Authenticated Users (`student`, `counselor`, `admin`, `management`):** Cookie sesi Supabase SSR (`@supabase/ssr`), diverifikasi ulang di server menggunakan `supabase.auth.getUser()` + `profiles.role` & `profiles.is_active`.
2. **Anonymous Reporter:** Cookie `rangkul_anon_session` (`HttpOnly; Secure; SameSite=Strict`) yang hanya diterbitkan setelah verifikasi `report_number` + `access_token` di `/api/anonymous/session`.
3. **Internal Edge Functions:** Header `x-internal-secret: <INTERNAL_EDGE_SHARED_SECRET>` (kecuali webhook publik Wablas yang memverifikasi token/signature webhook).

### 1.3 Rate Limiting Tiers
- `PUBLIC_ANON_SUBMIT`: maks 5 laporan per 15 menit (berbasis token bucket per-instansi/fingerprint non-PII atau batas global terproteksi tanpa menyimpan IP di DB).
- `ANON_AUTH_ATTEMPT`: maks 10 percobaan per 15 menit + lockout per `report_number` (`5` gagal = 15m, `10` gagal = 60m).
- `CHAT_MESSAGE`: maks 30 pesan per menit per laporan.
- `FILE_UPLOAD`: maks 5 file per laporan, maks 10 MB per file.
- `ADMIN_EXPORT`: maks 20 permintaan per menit.

---

## 2. Endpoint Publik & Pelapor Anonim

| Method | Path | Auth | Ringkasan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/public/metadata` | Public | Mengambil daftar `categories` aktif, daftar `classes` aktif (opsional konteks laporan), dan pengaturan publik non-sensitif (hotline darurat, batas upload). |
| `POST` | `/api/anonymous/reports` | Public | Membuat laporan anonim baru. Body: `categoryId`, `reportedClassId?`, `title`, `chronology`, `location`, `incidentAt`, `isEmergency`, `parties[]`, `consentGranted`. Response `201`: `{ reportNumber, accessToken, recoveryCode, expiresAt, emergencyContacts? }` (token & recovery hanya tampil 1x). |
| `POST` | `/api/anonymous/session` | Public | Membuka sesi pelacakan anonim. Body: `{ reportNumber, accessToken }`. Menyetel cookie `rangkul_anon_session` dan mengembalikan `{ ok: true, expiresAt }`. Error seragam `401` bila salah/terkunci. |
| `POST` | `/api/anonymous/recover` | Public | Rotasi kredensial via recovery code. Body: `{ reportNumber, recoveryCode }`. Menaikkan `token_version`, membatalkan sesi lama, mengembalikan `{ accessToken, recoveryCode }` baru 1x. |
| `DELETE` | `/api/anonymous/session` | Anon Cookie | Menghapus cookie sesi anonim (logout cepat). |
| `GET` | `/api/anonymous/report` | Anon Cookie | Mengambil status terkini, kategori, timeline `case_status_history` (tanpa catatan internal), dan daftar lampiran laporan miliknya. |
| `GET` | `/api/anonymous/messages` | Anon Cookie | Smart polling pesan chat. Query: `?after=<iso_timestamp>`. Hanya mengembalikan pesan `case_messages` laporan miliknya. |
| `POST` | `/api/anonymous/messages` | Anon Cookie | Mengirim pesan baru dari pelapor anonim (`sender_type = 'anonymous_reporter'`). Memicu notifikasi Wablas `new_student_message` (teredaksi). |
| `POST` | `/api/anonymous/attachments` | Anon Cookie | Mengunggah bukti (multipart `file`) untuk laporan anonim (maks total 5 file). Validasi magic bytes + strip EXIF + antrean `scan-attachment`. |

---

## 3. Endpoint Siswa (`role = 'student'`)

| Method | Path | Ringkasan |
| :--- | :--- | :--- |
| `GET` | `/api/student/dashboard` | Ringkasan jumlah laporan siswa, pesan belum dibaca, dan jadwal konseling mendatang. |
| `GET` | `/api/student/reports` | Daftar laporan teridentifikasi milik siswa (`WHERE report_identities.profile_id = auth.uid()`). |
| `POST` | `/api/student/reports` | Membuat laporan teridentifikasi (`is_anonymous = false`), otomatis menulis `report_identities`, `consent_records`, dan memicu notifikasi (atau `dispatch-critical-alert` bila `isEmergency = true`). |
| `GET` | `/api/student/reports/[id]` | Detail laporan milik siswa + timeline status + daftar lampiran (tidak termasuk `case_notes` atau `counseling_records`). |
| `GET` | `/api/student/reports/[id]/messages` | Riwayat chat rahasia milik siswa pada laporan tersebut. |
| `POST` | `/api/student/reports/[id]/messages` | Mengirim pesan ke Guru BK (`sender_type = 'student'`). |
| `POST` | `/api/student/reports/[id]/attachments` | Mengunggah bukti ke laporan teridentifikasi miliknya. |
| `GET` | `/api/student/counseling-sessions` | Daftar jadwal sesi konseling milik siswa. |
| `POST` | `/api/student/counseling-sessions` | Mengajukan permintaan jadwal konseling (`status = 'requested'`). |

---

## 4. Endpoint Guru BK / Konselor (`role = 'counselor'`)

| Method | Path | Ringkasan |
| :--- | :--- | :--- |
| `GET` | `/api/counselor/dashboard` | Metrik triase: laporan baru, kritis aktif, pesan siswa belum dibaca, sesi hari ini, kasus mendekati SLA. |
| `GET` | `/api/counselor/reports` | Daftar kasus berpaginasi dengan filter `status`, `urgency`, `categoryId`, `assignedToMe`, `isAnonymous`, `searchReportNumber`. |
| `GET` | `/api/counselor/reports/[id]` | Detail kasus terdekripsi, pihak terkait, pelapor (hanya jika `is_anonymous = false`), lampiran, riwayat status, penugasan. |
| `PATCH` | `/api/counselor/reports/[id]/status` | Transisi status via state machine tervalidasi + alasan wajib untuk `rejected`/`closed`/`reopen`. Menulis `case_status_history` & `audit_logs`. |
| `PATCH` | `/api/counselor/reports/[id]/urgency` | Memperbarui `urgency` (`low`/`medium`/`high`/`critical`). Bila naik ke `critical`, memicu `dispatch-critical-alert`. |
| `POST` | `/api/counselor/reports/[id]/assign` | Menugaskan konselor utama (`is_primary = true`) atau pendamping pada `case_assignments`. |
| `GET` / `POST` | `/api/counselor/reports/[id]/notes` | Membaca dan menambah catatan internal penanganan (`case_notes`, terenkripsi AES-256-GCM). |
| `GET` / `POST` | `/api/counselor/reports/[id]/messages` | Membaca (dan menandai sudah dibaca) serta mengirim balasan chat ke siswa/pelapor anonim. |
| `POST` | `/api/counselor/attachments/[id]/signed-url` | Menerbitkan Signed URL 60 detik untuk file bukti. **Fail-closed:** menolak `409` jika `scan_status !== 'clean'`. Mencatat `audit_logs`. |
| `POST` | `/api/counselor/reports/[id]/revoke-anonymous-token` | Mencabut `anonymous_access` jika diduga token bocor (`revoked_at = now()`). |
| `GET` / `POST` | `/api/counselor/counseling-sessions` | Daftar dan pembuatan jadwal sesi konseling (`scheduled`). Memicu notifikasi `counseling_scheduled`. |
| `PATCH` | `/api/counselor/counseling-sessions/[id]` | Reschedule, selesaikan (`completed`), atau batalkan (`cancelled`) sesi konseling. |
| `GET` / `PUT` | `/api/counselor/counseling-records/[sessionId]` | Membaca & menyimpan rekam konseling privat (`counseling_records`). **Hanya konselor pemilik sesi** yang diizinkan (`403` untuk konselor lain). |

---

## 5. Endpoint Admin (`role = 'admin'`)

> **Pembatasan Keras:** Tidak ada endpoint `/api/admin/*` yang membaca tabel `reports`, `report_identities`, `case_notes`, `case_messages`, `counseling_sessions`, maupun `counseling_records`.

| Method | Path | Ringkasan |
| :--- | :--- | :--- |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/classes` | CRUD master kelas. |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/students` | CRUD master siswa (`students` + relasi kelas/NISN). |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/teachers` | CRUD master guru & status piket/konselor (`teachers`). |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/categories` | CRUD kategori pengaduan. |
| `GET` / `POST` / `PATCH` | `/api/admin/users` | Manajemen akun & role pengguna pada `profiles` + `auth.admin`. |
| `GET` / `PATCH` | `/api/admin/settings` | Pengaturan sistem non-secret pada `system_settings`. |
| `GET` / `PATCH` | `/api/admin/wablas-config` | Mengelola toggle Wablas, nomor tes, template non-PII, tanpa mengembalikan `WABLAS_TOKEN`/`WABLAS_SECRET_KEY`. |
| `POST` | `/api/admin/wablas-test` | Memicu Edge Function uji kirim pesan tes ke nomor Guru BK piket yang ditentukan. |
| `GET` | `/api/admin/audit-logs` | Membaca `audit_logs` dengan filter aksi/tanggal. |
| `GET` | `/api/admin/notification-logs` | Membaca `notification_logs` & ringkasan `notification_outbox` (tanpa isi/nomor sensitif siswa). |

---

## 6. Endpoint Manajemen (`role = 'management'`)

| Method | Path | Ringkasan |
| :--- | :--- | :--- |
| `GET` | `/api/management/overview` | Memanggil RPC `get_management_overview` (total kasus, selesai, aktif, SLA rata-rata). |
| `GET` | `/api/management/stats/categories` | Distribusi laporan per kategori via RPC `get_management_category_stats`. |
| `GET` | `/api/management/stats/classes` | Distribusi per kelas via RPC `get_management_class_stats` dengan supresi *k-anonymity* (`k >= 3`). |
| `GET` | `/api/management/stats/trends` | Tren laporan masuk & selesai per minggu/bulan via RPC. |
| `GET` | `/api/management/stats/response-times` | Evaluasi waktu respons pertama & waktu penyelesaian per urgensi. |
| `GET` | `/api/management/export` | Menghasilkan file unduhan agregat (`format=csv` atau `format=pdf`) tanpa baris kasus individual. |

---

## 7. Supabase Edge Functions

| Function | Trigger | Tugas & Kontrak |
| :--- | :--- | :--- |
| `process-notification-outbox` | `pg_cron` (tiap 1 menit) / internal | Mengklaim item `notification_outbox` dengan `FOR UPDATE SKIP LOCKED`, mengirim ke `POST https://wablas.com/api/v2/send-message`, menulis `notification_logs`, menjadwalkan exponential backoff (1m, 2m, 4m, 8m, 16m) atau `dead_letter`. |
| `dispatch-critical-alert` | Dipanggil langsung Next.js saat laporan/eskalasi `critical` | Mengirim peringatan darurat instan ke seluruh Guru BK piket via Wablas API v2 tanpa menunggu cron; mencatat log dan menandai item outbox agar tidak terkirim ganda. |
| `wablas-webhook` | HTTP POST dari server Wablas | Memvalidasi token webhook, mencocokkan `provider_message_id` / `reference_id`, menulis pembaruan status (`delivered`, `read`, `failed`) ke `notification_logs`. |
| `scan-attachment` | Dipanggil saat upload bukti selesai | Mengunduh sementara object dari bucket `report-evidence` (via service role internal), memindai malware/signature, memperbarui `scan_status` (`clean`/`infected`), serta menghapus file otomatis bila `infected`. |
