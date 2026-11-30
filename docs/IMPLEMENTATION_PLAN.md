# Implementation Plan & Milestone Roadmap — Rangkul

Pembangunan **Rangkul** dilakukan secara bertahap melalui **10 Milestone (M0–M9)**. Setiap milestone wajib melewati quality gate (`typecheck`, `lint`, `unit/integration tests`, tinjauan keamanan, pembaruan dokumentasi) dan mendapat **persetujuan eksplisit pengguna** sebelum melanjutkan ke milestone berikutnya.

---

## Ringkasan Milestone

| Milestone | Fokus Utama | Status |
| :--- | :--- | :--- |
| **M0** | Analisis Kebutuhan, PRD, ERD, Technical Design, Security, API, UI/UX, Test Plan, Roadmap | **Selesai** |
| **M1** | Scaffolding Next.js + TypeScript Strict + Tailwind + shadcn/ui + Primitif Kriptografi & Security | **Selesai** |
| **M2** | Migrasi Database PostgreSQL (22 Tabel), Trigger, Helper Functions, RLS Policies & Seed | **Selesai** |
| **M3** | Autentikasi Supabase SSR, RBAC Middleware & Modul Admin (Master Data + Audit Log) | **Selesai** |
| **M4** | Modul Pengaduan Anonim, Siklus Token/Recovery, Pelacakan Status & Chat Anonim | **Selesai** |
| **M5** | Modul Portal Siswa (Dashboard, Pengaduan Teridentifikasi, Konseling, Pusat Perlindungan) | **Selesai** |
| **M6** | Modul Workspace Guru BK (Triase, State Machine Kasus, Darurat, Chat, Konseling Privat) | **Selesai** |
| **M7** | Integrasi Wablas API v2 (Outbox, Edge Functions, Webhook) & Pipeline Scan Lampiran | **Selesai** |
| **M8** | Modul Dashboard Manajemen (Statistik Agregat *k-Anonymity* & Export CSV/PDF) | **Selesai** |
| **M9** | E2E Testing (Playwright), Hardening Keamanan, Audit Aksesibilitas & Kesiapan Produksi | **Selesai** |

---

## Rincian Milestone

### Milestone 0 — Dokumentasi & Arsitektur (Current)
- **Deliverables:** `PRD.md`, `ERD.md`, `TECHNICAL_DESIGN.md`, `SECURITY.md`, `API_SPECIFICATION.md`, `UI_UX_GUIDELINES.md`, `TEST_PLAN.md`, `IMPLEMENTATION_PLAN.md`, `README.md`, `.env.example`.
- **Gate:** Tinjauan arsitektur dan persetujuan pengguna.

### Milestone 1 — Project Scaffolding & Primitif Keamanan
- **Scope:**
  - Inisialisasi Next.js App Router, TypeScript strict (`strict: true`, `noUncheckedIndexedAccess: true`), Tailwind CSS, palet warna Rangkul, `Inter`, `lucide-react`, `shadcn/ui`, `zod`, `react-hook-form`, `@supabase/supabase-js`, `@supabase/ssr`, `vitest`.
  - Implementasi modul fondasi murni (`src/lib/crypto/field-encryption.ts`, `src/lib/crypto/anonymous-token.ts`, `src/lib/security/rate-limit.ts`, `src/lib/security/file-validator.ts`, `src/lib/workflows/case-state-machine.ts`, `src/lib/wablas/redaction.ts`, `src/lib/supabase/*`).
  - Konfigurasi Security Headers di `next.config.*` & komponen UI bersama (`QuickExitButton`, `StatusBadge`, `EmptyState`).
- **Verifikasi:** `tsc --noEmit`, `eslint`, unit test Vitest untuk enkripsi AES-256-GCM, hash/timing-safe token anonim, state machine kasus, redaksi pesan, dan validator file.

### Milestone 2 — Database Schema (22 Tabel) & RLS Policies
- **Scope:**
  - Penulisan versioned SQL migrations di `supabase/migrations/` untuk enum, seluruh 22 tabel, indeks, partial unique index, trigger `updated_at` & *append-only*, serta konfigurasi private bucket `report-evidence`.
  - Implementasi lengkap kebijakan RLS pada seluruh 22 tabel (termasuk larangan total bagi `admin` & `management` pada data kasus/konseling) serta RPC agregasi *k-anonymity* (`k >= 3`).
  - `supabase/seed.sql` untuk kategori pengaduan awal dan `system_settings` default.
- **Verifikasi:** Validasi sintaks migrasi SQL, eksekusi migrasi di proyek/instance Supabase, uji integrasi matriks RLS positif & negatif, `typecheck`, `lint`.

### Milestone 3 — Autentikasi, RBAC & Modul Admin
- **Scope:**
  - Halaman Login & alur sesi SSR `@supabase/ssr`, middleware proteksi rute berbasis role, pemisahan layout 4 role.
  - Halaman & API Modul Admin: CRUD `classes`, `students`, `teachers`, `categories`, manajemen akun & role (`users`), pengaturan sistem & konfigurasi non-secret Wablas (`settings`, `wablas-config`), tampilan `audit_logs` dan `notification_logs`.
- **Verifikasi:** Unit + integration test pembuktian Admin tidak bisa mengakses data kasus, CSRF/Origin check pada mutasi Admin, `typecheck`, `lint`.

### Milestone 4 — Pengaduan Anonim, Token/Recovery & Chat Anonim
- **Scope:**
  - Landing page Rangkul + wizard pengaduan anonim mobile-first (termasuk kartu bantuan darurat & pemberitahuan batasan anonimitas).
  - Endpoint `POST /api/anonymous/reports`, `POST /api/anonymous/session`, `POST /api/anonymous/recover`, `GET /api/anonymous/report`, `GET/POST /api/anonymous/messages`, `POST /api/anonymous/attachments`.
  - Layar kredensial satu kali + konfirmasi simpan + halaman lacak & chat anonim dengan smart polling.
- **Verifikasi:** Test unit & integrasi lockout brute-force, expiry, token rotation via recovery code, zero-IP logging, upload sanitasi EXIF, `typecheck`, `lint`.

### Milestone 5 — Portal Siswa & Pengaduan Teridentifikasi
- **Scope:**
  - Dashboard siswa, wizard pengaduan teridentifikasi (tautan ke `report_identities` + `consent_records`), detail laporan & chat Realtime siswa, halaman pengajuan & daftar jadwal konseling, serta halaman Informasi Perlindungan Siswa.
- **Verifikasi:** Test anti-IDOR antar siswa, siswa tidak dapat melihat `case_notes`/`counseling_records`, `typecheck`, `lint`.

### Milestone 6 — Workspace Guru BK, Penanganan Kasus & Konseling Privat
- **Scope:**
  - Dashboard triase konselor, daftar laporan dengan filter & banner kasus `critical`, detail kronologi terdekripsi, pengelolaan pihak terkait & penugasan, state machine perubahan status & urgensi, catatan internal (`case_notes`), chat Realtime konselor-siswa, manajemen sesi konseling & rekam konseling privat (`counseling_records` terisolasi per konselor pemilik), serta pencabutan token anonim.
- **Verifikasi:** Test state machine, isolasi `counseling_records` antar konselor, audit log setiap perubahan status dan akses bukti, `typecheck`, `lint`.

### Milestone 7 — Wablas WhatsApp API v2 & Pipeline Pemindaian Lampiran
- **Scope:**
  - Penulisan 4 Supabase Edge Functions: `process-notification-outbox`, `dispatch-critical-alert`, `wablas-webhook`, `scan-attachment`.
  - Konfigurasi `pg_cron` outbox & eskalasi SLA kritis 15 menit; integrasi tombol Test Koneksi Wablas di Admin.
  - Penegakan fail-closed pada endpoint Signed URL (60 detik) terhadap `scan_status === 'clean'`.
- **Verifikasi:** Test mock Wablas (sukses, gagal, backoff, dead_letter, redaksi bebas PII), test kegagalan Wablas tidak membatalkan penyimpanan laporan, test fail-closed malware scan, `typecheck`, `lint`.

### Milestone 8 — Dashboard Manajemen & Export Agregat
- **Scope:**
  - UI Dashboard Manajemen: KPI cards, grafik distribusi kategori, grafik kelas dengan catatan *k-anonymity* (`k >= 3`), grafik tren waktu, evaluasi SLA waktu respons.
  - Endpoint `/api/management/*` dan export agregat CSV/PDF bebas data individual.
- **Verifikasi:** Test RPC *k-anonymity* dengan dataset `< 3` laporan pada satu kelas, validasi isi file export bebas PII, `typecheck`, `lint`.

### Milestone 9 — E2E Playwright, Security Audit & Readiness Produksi
- **Scope:**
  - Suite E2E Playwright penuh (`T-E2E-01` s.d. `T-E2E-05`) pada viewport mobile & desktop.
  - Audit CSP/Security Headers, pemeriksaan aksesibilitas dasar, verifikasi checklist deployment Vercel + Supabase + Wablas Secrets, dan pembaruan akhir seluruh dokumentasi.
- **Verifikasi:** Full CI check (`typecheck`, `lint`, `vitest`, `playwright`, `next build`).
