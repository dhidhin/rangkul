# Changelog — Rangkul (SMK TJP Tuban)

Semua perubahan penting pada platform **Rangkul — Ruang Aman dan Peduli Siswa** dicatat pada berkas ini.

---

## [1.0.0] — 2026-12-01

### Rilis Penuh & Kesiapan Sekolah (M0–M9)

- **Arsitektur & Database (M0–M2):**
  - Dokumentasi lengkap PRD, ERD (22 tabel), Technical Design, STRIDE Security Architecture, API Specification, UI/UX Trauma-Informed Guidelines, Test Plan, dan Production Readiness.
  - 6 migrasi PostgreSQL versioned mencakup 22 tabel dengan RLS ketat, trigger *append-only*, bucket privat `report-evidence`, serta 5 RPC manajemen berproteksi *k-anonymity* (`k >= 3`).
- **Autentikasi, Admin & RBAC (M3):**
  - Autentikasi SSR `@supabase/ssr` untuk 4 role (`student`, `counselor`, `admin`, `management`) dengan Next.js Proxy route protection.
  - Konsol Admin untuk master kelas, siswa, guru/BK, kategori, akun, pengaturan sistem, konfigurasi Wablas, dan log audit tanpa akses baca ke data kasus/konseling.
- **Pelaporan Anonim & Portal Siswa (M4–M5):**
  - Wizard pengaduan anonim 4 langkah tanpa login dengan token akses 256-bit, kode pemulihan 128-bit, lockout brute-force, pelacakan status + smart polling chat rahasia, pembersihan metadata EXIF (`sharp`), serta tombol *Keluar Cepat*.
  - Portal siswa teridentifikasi dengan chat Realtime, persetujuan (*consent*), dan pengajuan konseling.
- **Workspace Guru BK & Integrasi Wablas v2 (M6–M7):**
  - Triase kasus, *state machine* status & urgensi, eskalasi darurat `critical` (target SLA ≤ 15 menit), catatan internal, jadwal & rekam konseling privat terisolasi per konselor pemilik, pencabutan token anonim, dan Signed URL 60 detik *fail-closed* setelah lolos *malware scan*.
  - 4 Supabase Edge Functions (`process-notification-outbox`, `dispatch-critical-alert`, `wablas-webhook`, `scan-attachment`) dengan pola outbox, *exponential backoff*, dan redaksi pesan bebas PII.
- **Dashboard Manajemen, E2E & Identitas SMK TJP Tuban (M8–M9+):**
  - Dashboard analitik agregat *k-anonymity* dengan grafik kategori, kelas, tren mingguan/bulanan, kepatuhan SLA, dan export CSV (anti *formula injection*) serta PDF.
  - Audit keamanan statis (`security-hardening-audit.test.ts`), suite E2E Playwright Desktop (`1280x800`) & Mobile (`375x812`), workflow GitHub Actions CI, dan `vercel.json` (`sin1`).
  - Integrasi tampilan visual modern, 4 ilustrasi edukasi lokal, materi penting *anti-bullying* di Beranda & `/perlindungan`, pesan error validasi per-field di `client-fetch.ts`, serta identitas & logo resmi **SMK TJP Tuban (SMK Taruna Jaya Prawira Tuban)**.
