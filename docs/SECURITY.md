# Security Architecture & Controls — Rangkul

**Prinsip Utama:** Defense-in-Depth, Least Privilege, Zero-Trust Frontend, Privacy by Design (UU PDP No. 27/2022).

---

## 1. Threat Model (STRIDE) — Konteks Sekolah

| Ancaman | Skenario Risiko di Sekolah | Mitigasi Arsitektur |
| :--- | :--- | :--- |
| **Spoofing** | Siswa atau pihak luar mencoba menebak `report_number` + `access_token` atau memalsukan role di client. | Token CSPRNG 256-bit, verifikasi `HMAC-SHA256` + `timingSafeEqual`, lockout per-laporan, rate limit ketat, role diverifikasi dari tabel `profiles` via JWT/RLS (bukan header/localStorage). |
| **Tampering** | Manipulasi status kasus, modifikasi log audit, atau unggah file berbahaya (eksekutable disamarkan jadi PDF/JPG). | State machine status sisi server, tabel log *append-only* via trigger DB, verifikasi magic bytes + `sharp` re-encoding + malware scanning fail-closed. |
| **Repudiation** | Seseorang menyangkal telah mengubah urgensi, membuka bukti rahasia, atau mengubah role pengguna. | Seluruh aksi sensitif dicatat di `audit_logs` dan `case_status_history` dengan `actor_profile_id` dan timestamp server. |
| **Information Disclosure** | **Admin IT** mengintip laporan bullying, **Manajemen** mengidentifikasi pelapor lewat grafik kelas kecil, kebocoran lewat pesan WhatsApp atau metadata EXIF foto. | **Admin = DENY total** di RLS tabel kasus/konseling; **Management** hanya lewat RPC agregat *k-anonymity* (`k >= 3`); WhatsApp dilarang memuat PII/kronologi; EXIF dihapus server-side; kolom sensitif terenkripsi AES-256-GCM. |
| **Denial of Service** | Spam laporan anonim massal atau flood upload bukti besar untuk melumpuhkan antrean BK & kuota Wablas. | Rate limiting per-rute & burst limit, batas 10 MB/file maks 5 file, outbox terpisah dengan backoff, kegagalan Wablas tidak memblokir penyimpanan. |
| **Elevation of Privilege** | IDOR antar siswa (mengakses `/api/student/reports/<id-orang-lain>`) atau konselor membaca `counseling_records` milik konselor lain tanpa izin. | RLS PostgreSQL memeriksa kepemilikan di DB + otorisasi eksplisit di setiap Route Handler. |

---

## 2. Matriks RBAC & Row Level Security (RLS) Lengkap (22 Tabel)

Legenda: `R` = Read (Select), `C` = Create (Insert), `U` = Update, `D` = Delete, `Own` = Hanya miliknya, `Assigned/BK` = Guru BK aktif, `RPC` = Hanya via fungsi agregasi aman, `—` = **DENY TOTAL**.

| # | Tabel | `anon` | `student` | `counselor` | `admin` | `management` | `service_role` |
| :- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `profiles` | — | R/U(Own, non-role) | R(Counselors+Own) | R/C/U(All) | R(Own) | Full |
| 2 | `classes` | — | R(Active) | R(Active) | R/C/U/D | R(Active) | Full |
| 3 | `students` | — | R(Own) | R(Active) | R/C/U/D | — | Full |
| 4 | `teachers` | — | R(Counselors basic) | R(Active) | R/C/U/D | — | Full |
| 5 | `categories` | R(Active) | R(Active) | R(Active) | R/C/U/D | R(Active) | Full |
| 6 | `reports` | — | R(Own via identity) / C | R/U(BK) | **—** | **— (RPC only)** | Full |
| 7 | `report_identities` | — | R/C(Own) | R(BK) | **—** | **—** | Full |
| 8 | `report_parties` | — | R/C(Own report) | R/C/U(BK) | **—** | **—** | Full |
| 9 | `report_attachments` | — | R/C(Own report) | R/C(BK) | **—** | **—** | Full |
| 10 | `case_assignments` | — | — | R/C/U(BK) | **—** | **—** | Full |
| 11 | `case_notes` | — | **—** | R/C/U(Author/Assigned) | **—** | **—** | Full |
| 12 | `case_messages` | — | R/C(Own report, non-internal) | R/C/U(read flags) | **—** | **—** | Full |
| 13 | `case_status_history` | — | R(Own report, reason redacted) | R/C(BK, append-only) | **—** | **—** | Full |
| 14 | `counseling_sessions` | — | R/C(Own request) | R/C/U(BK) | **—** | **—** | Full |
| 15 | `counseling_records` | — | **—** | R/C/U(Owner Counselor) | **—** | **—** | Full |
| 16 | `anonymous_access` | — | **—** | **—** | **—** | **—** | Full (Server Route Only) |
| 17 | `consent_records` | — | R/C(Own) | R(Related report) | — | — | Full |
| 18 | `notifications` | — | R/U(Own) | R/U(Own) | R/U(Own) | R/U(Own) | Full |
| 19 | `notification_outbox` | — | — | — | — | — | Full (Edge Worker) |
| 20 | `notification_logs` | — | — | — | R(Technical status) | — | Full |
| 21 | `system_settings` | R(Public subset via API) | R(Public subset via API) | R(Non-sensitive) | R/C/U(Non-secret) | R(Non-sensitive) | Full |
| 22 | `audit_logs` | — | — | — | R(Technical logs) | — | Full (Append-only) |

> **Penegasan Kritis:**
> 1. **Admin tidak memiliki kebijakan `SELECT` sama sekali** pada tabel `reports`, `report_identities`, `report_parties`, `report_attachments`, `case_notes`, `case_messages`, `counseling_sessions`, `counseling_records`, dan `anonymous_access`.
> 2. **Management** hanya mengakses statistik melalui fungsi PostgreSQL `SECURITY DEFINER` yang menghitung agregat dan menerapkan *k-anonymity* (`k >= 3`), bukan query langsung ke `reports`.
> 3. **Alur Anonim** tidak pernah menggunakan Supabase `anon` role untuk membaca tabel kasus secara langsung; seluruh akses anonim melewati Route Handler Next.js yang memvalidasi cookie bertanda tangan + `anonymous_access` di DB sebelum mengakses data dengan scope `report_id` tunggal.

---

## 3. Keamanan Pengaduan Anonim & Kriptografi

### 3.1 Token, Recovery Code & Hash
- `access_token`: 32 byte CSPRNG (`256-bit` entropy), tidak pernah disimpan dalam bentuk plaintext di database maupun log.
- `recovery_code`: 16 byte CSPRNG (`128-bit` entropy), diformat mudah dibaca (`XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX`), hanya ditampilkan sekali setelah pembuatan laporan atau pemulihan.
- Penyimpanan DB: `HMAC-SHA256(ANONYMOUS_TOKEN_PEPPER, value)` disimpan sebagai hex/base64url. Verifikasi menggunakan `crypto.timingSafeEqual` untuk mencegah *timing attack*.

### 3.2 Brute-Force, Lockout, Expiry & Revocation
- Setiap kegagalan verifikasi `access_token` atau `recovery_code` menaikkan `failed_attempts`:
  - `>= 5` gagal → `locked_until = now() + 15 minutes`
  - `>= 10` gagal → `locked_until = now() + 60 minutes`
- Pesan error selalu seragam (`401 Invalid report credentials or access locked`) tanpa membedakan apakah `report_number` ada atau token salah (*anti-enumeration*).
- **Kedaluwarsa:** Default 90 hari (`expires_at`), diperpanjang otomatis atau melalui pengaturan sistem; setelah lewat, akses baca/chat anonim ditutup.
- **Pencabutan (*Revocation*):** Konselor atau sistem dapat mengisi `revoked_at` jika token dilaporkan bocor; siswa tetap dapat menerbitkan ulang melalui `recovery_code` selama tidak diblokir permanen.

### 3.3 Kebijakan Zero-Tracking Metadata & Kejujuran Anonimitas
- Rute `/api/anonymous/*` **tidak mencatat** alamat IP, `User-Agent`, `X-Forwarded-For`, ataupun sidik jari perangkat ke database atau file log.
- UI secara eksplisit menyatakan batasan anonimitas: jika siswa memakai jaringan Wi-Fi sekolah yang melakukan inspeksi lalu lintas, memakai perangkat milik sekolah/orang lain, atau mengunggah bukti berwajah/menyebutkan nama unik, pihak eksternal di luar sistem Rangkul mungkin masih dapat menyimpulkan identitasnya.

### 3.4 Enkripsi Data Sensitif (AES-256-GCM)
- Setiap pesan terenkripsi memakai IV acak 12 byte baru (`crypto.randomBytes(12)`) dan auth tag 16 byte sehingga ciphertext selalu berbeda meski plaintext identik dan terlindung dari manipulasi.
- Kunci disimpan sebagai JSON map berversi (`FIELD_ENCRYPTION_KEYS_JSON`) untuk mendukung rotasi kunci berkala melalui skrip re-enkripsi latar belakang.

---

## 4. Keamanan Penyimpanan File & Malware Scanning

1. **Private Bucket:** Bucket `report-evidence` berstatus `public = false` tanpa akses langsung anon/authenticated untuk list bucket.
2. **Validasi Upload Berlapis:**
   - Cek ukuran file (maks 10 MB, maks 5 file/laporan).
   - Cek ekstensi DAN **magic bytes** file aktual (bukan mempercayai `Content-Type` header dari browser).
   - Tolak tipe berbahaya (`svg`, `html`, `exe`, `sh`, `js`, `zip`, `docx` dengan makro, dll.).
   - Re-encode gambar (`JPEG`/`PNG`/`WEBP`) via `sharp` guna menghapus EXIF (lokasi GPS, tipe HP, waktu foto) dan melumpuhkan payload tersembunyi di metadata gambar.
3. **Malware Scanning (Fail-Closed):**
   - File baru berstatus `pending`. Edge Function `scan-attachment` melakukan pemindaian (integrasi ClamAV/Scanner API atau pemeriksaan integritas ketat bila layanan eksternal dikonfigurasi).
   - Selama `scan_status !== 'clean'`, API menolak menerbitkan Signed URL unduhan.
   - Jika terdeteksi `infected`, object segera dihapus dari Storage dan dicatat di `audit_logs`.
4. **Signed URL Singkat:** Hanya berlaku **60 detik** dan hanya diterbitkan setelah otorisasi akses kasus + pencatatan audit `ATTACHMENT_SIGNED_URL_ISSUED`.

---

## 5. Keamanan Aplikasi Web, CSRF, XSS, SQLi & Headers

- **HTTP Security Headers (diterapkan di `next.config` / Middleware):**
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: no-referrer` (krusial agar URL halaman pelacakan tidak bocor di header Referer saat klik Quick Exit)
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Content-Security-Policy` ketat: `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, pembatasan `connect-src` hanya ke domain aplikasi & Supabase project URL.
- **CSRF Protection:**
  - Cookie autentikasi & `rangkul_anon_session` memakai `HttpOnly`, `Secure`, `SameSite=Strict` (atau `Lax` khusus alur callback auth).
  - Seluruh request mutasi (`POST`, `PATCH`, `PUT`, `DELETE`) memverifikasi kesesuaian header `Origin` / `Referer` terhadap `NEXT_PUBLIC_APP_URL`.
- **XSS & SQL Injection Prevention:**
  - Seluruh input divalidasi dengan **Zod** dan dibersihkan dari tag HTML berbahaya (plain-text rendering di React tanpa `dangerouslySetInnerHTML`).
  - Seluruh query menggunakan parameter terikat PostgREST / Supabase SDK atau parameterized RPC PostgreSQL (tidak ada interpolasi string SQL).
- **IDOR Prevention:**
  - Tidak pernah mempercayai `student_id`, `counselor_id`, atau `role` dari body request; seluruh aktor diturunkan dari session terverifikasi di server dan diperkuat dengan RLS PostgreSQL.
- **Session Management:**
  - Memakai `@supabase/ssr` dengan rotasi token otomatis, batas idle timeout untuk role sensitif (`counselor`, `admin`, `management`), dan verifikasi `profiles.is_active = true` di setiap request server.

---

## 6. Secrets Management & Backup Strategy

### 6.1 Klasifikasi Secrets
- **Publik (`NEXT_PUBLIC_*`):** HANYA `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Server Next.js Only (Vercel Encrypted Env):** `SUPABASE_SERVICE_ROLE_KEY`, `FIELD_ENCRYPTION_KEYS_JSON`, `ACTIVE_ENCRYPTION_KEY_ID`, `ANONYMOUS_TOKEN_PEPPER`, `ANONYMOUS_SESSION_SECRET`, `INTERNAL_EDGE_SHARED_SECRET`.
- **Supabase Edge Functions Secrets Only:** `WABLAS_TOKEN`, `WABLAS_SECRET_KEY`, `WABLAS_WEBHOOK_SECRET`, `MALWARE_SCANNER_API_KEY`, `INTERNAL_EDGE_SHARED_SECRET`.

### 6.2 Backup & Recovery Strategy
- **Database:** Supabase automated daily backups + Point-in-Time Recovery (PITR) terenkripsi.
- **Pemisahan Kunci Backup:** Backup PostgreSQL hanya berisi ciphertext (`*_encrypted`); `FIELD_ENCRYPTION_KEYS_JSON` disimpan terpisah di secret manager Vercel & vault offline terenkripsi pengelola sekolah sehingga kebocoran snapshot database saja tidak membuka isi kronologi maupun catatan konseling.
- **Retensi Data (UU PDP):** Pengaturan masa retensi kasus selesai/arsip dan prosedur anonimisasi permanen yang terdokumentasi di `system_settings` dan `audit_logs`.
