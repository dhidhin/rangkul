<div align="center">
  <img src="./public/images/logo-smk-tjp-tuban.png" alt="Logo SMK TJP Tuban" width="96" height="96" />
  <h1>Rangkul — SMK TJP Tuban</h1>
  <p><strong>Ruang Aman dan Peduli Siswa</strong> (<em>Student SafeCare</em>)</p>
  <p><em>"Berani Bercerita, Aman Terlindungi"</em></p>

  [![Rangkul CI Quality Gate](https://github.com/dhidhin/rangkul/actions/workflows/ci.yml/badge.svg)](https://github.com/dhidhin/rangkul/actions/workflows/ci.yml)
  ![Next.js App Router](https://img.shields.io/badge/Next.js-16_App_Router-142B4A)
  ![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-2563EB)
  ![Supabase RLS](https://img.shields.io/badge/Supabase-22_Tables_RLS-16A36A)
</div>

---

**Rangkul** adalah platform web resmi perlindungan siswa, pelaporan perundungan (*bullying*), pencegahan kekerasan, dan layanan konseling sekolah untuk **SMK TJP Tuban (SMK Taruna Jaya Prawira Tuban)**. Aplikasi ini dirancang *production-grade* dengan isolasi data berbasis PostgreSQL Row-Level Security (RLS), enkripsi kolom sensitif AES-256-GCM, pelaporan anonim terproteksi token, serta notifikasi WhatsApp otomatis ke Guru BK melalui Wablas API v2.

---

## Fitur Utama per Role

- **Pelapor Publik & Siswa (`student` & Anonim Tanpa Login):**
  - Pengaduan anonim tanpa akun (nomor laporan unik `RNK-...`, token akses 256-bit, dan kode pemulihan 128-bit yang hanya disimpan dalam bentuk hash `HMAC-SHA256`).
  - Pengaduan teridentifikasi dengan persetujuan (*consent*), unggah bukti aman (validasi magic bytes + pembersihan metadata EXIF foto), pelacakan status kasus, chat rahasia dengan Guru BK, pengajuan & jadwal konseling, tombol *Keluar Cepat (Quick Exit)*, serta pusat edukasi *anti-bullying* (`/perlindungan`).
- **Guru BK / Konselor (`counselor`):**
  - Dashboard triase laporan, verifikasi & penilaian urgensi (`low`, `medium`, `high`, `critical`), penugasan kasus, pengelolaan bukti (Signed URL 60 detik *fail-closed* setelah lolos *malware scan*), catatan penanganan internal, chat *realtime* siswa, jadwal & catatan konseling privat (terisolasi per konselor pemilik), pencabutan token anonim, serta eskalasi darurat `critical`.
- **Admin Sekolah (`admin`):**
  - Manajemen master kelas, siswa, guru & Guru BK piket, kategori pengaduan, akun pengguna & role, pengaturan operasional sistem, uji koneksi & konfigurasi non-rahasia Wablas, serta audit log teknis — **tanpa akses baca ke isi laporan, identitas pelapor, bukti, chat, maupun catatan konseling**.
- **Manajemen Sekolah (`management`):**
  - Dashboard statistik agregat melalui RPC *SECURITY DEFINER* aman (distribusi kategori, statistik per kelas terproteksi *k-anonymity* `k >= 3`, tren mingguan/bulanan, evaluasi kepatuhan SLA waktu respons) serta export laporan agregat CSV (anti *formula injection*) dan PDF.

---

## Ringkasan Arsitektur Keamanan

| Lapisan | Mekanisme yang Diterapkan |
| :--- | :--- |
| **Database Authorization** | PostgreSQL **RLS aktif pada seluruh 22 tabel**, pemisahan domain identitas/laporan/konseling, trigger *append-only* pada `audit_logs`, `case_status_history`, dan `notification_logs`. |
| **Enkripsi Data Sensitif** | Enkripsi aplikasi **AES-256-GCM** (`v1:<keyId>:<iv>:<tag>:<ciphertext>`) dengan dukungan rotasi kunci (`FIELD_ENCRYPTION_KEYS_JSON`). |
| **Pelaporan Anonim** | Zero IP/User-Agent logging, `HMAC-SHA256` dengan `timingSafeEqual`, lockout brute-force 5 percobaan (15 menit), rotasi token via *recovery code*, cookie sesi `HttpOnly`/`Strict`. |
| **Upload Bukti & Storage** | Bucket privat non-publik (`report-evidence`), batas ukuran 10 MB & maks 5 file/laporan, cek magic bytes, strip metadata EXIF (`sharp`), *fail-closed* Signed URL 60 detik (`scan_status = 'clean'`). |
| **Notifikasi WhatsApp** | Kredensial Wablas disimpan eksklusif di **Supabase Edge Function Secrets**, pola *transactional outbox* + *exponential backoff* + jalur cepat `critical`, template teredaksi tanpa PII/kronologi/URL bukti. |
| **HTTP & Bundle Security** | Header ketat (`CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`), `poweredByHeader: false`, nol secret server di client bundle. |

---

## Tech Stack

- **Frontend & Server Layer:** Next.js 16 (App Router), React 19, TypeScript strict mode, Tailwind CSS v4, shadcn/ui, Lucide Icons, React Hook Form, Zod.
- **Backend & Database:** Supabase (PostgreSQL + RLS, Auth SSR `@supabase/ssr`, Private Storage, Realtime, Edge Functions Deno, `pg_cron` + `pg_net`).
- **Notifikasi WhatsApp:** Wablas API v2 (`POST https://wablas.com/api/v2/send-message`).
- **Pengujian & CI/CD:** Vitest, `@electric-sql/pglite` (integrasi RLS PostgreSQL lokal), Playwright (Desktop `1280x800` & Mobile `375x812`), GitHub Actions, Vercel.

---

## Struktur Direktori Utama

```text
├── .github/                  # CI Quality Gate, PR template & Issue templates
├── docs/                     # PRD, ERD, Security, API Spec, UI/UX, Test Plan & Production Guide
├── public/images/            # Logo SMK TJP Tuban & ilustrasi edukasi lokal
├── src/
│   ├── app/                  # Halaman publik, auth, 4 portal role & Route Handlers (/api/*)
│   ├── components/           # Komponen UI & modul per role (anonymous, student, counselor, admin, management)
│   ├── lib/                  # Auth/RBAC, enkripsi, token anonim, rate limit, CSRF, validasi, Wablas, RPC
│   └── types/                # Definisi tipe domain & tabel database
├── supabase/
│   ├── migrations/           # 6 file migrasi SQL berurutan (tabel, trigger, RLS, RPC k-anonymity, storage, SLA)
│   ├── functions/            # 4 Edge Functions (outbox, critical alert, wablas webhook, malware scan)
│   └── seed.sql              # Kategori pengaduan & pengaturan sistem awal
└── tests/
    ├── unit/                 # Unit tests & audit keamanan otomatis
    ├── integration/          # Uji matriks RLS & RPC k-anonymity pada PostgreSQL PGlite
    └── e2e/                  # Playwright E2E desktop & mobile
```

---

## Panduan Menjalankan di Lokal (Quickstart)

### 1. Prasyarat
- Node.js **v20+** (disarankan **v24 LTS**) dan npm **v10+**.
- Proyek **Supabase** (Free tier atau staging).

### 2. Instalasi & Konfigurasi `.env.local`

```bash
git clone https://github.com/dhidhin/rangkul.git
cd rangkul
npm install
cp .env.example .env.local
```

Generate kunci rahasia server melalui terminal lalu isikan ke `.env.local`:

```bash
# Kunci enkripsi AES-256-GCM (32 byte Base64, wajib 44 karakter Base64)
node -e "console.log(JSON.stringify({ k1: require('crypto').randomBytes(32).toString('base64') }))"

# Pepper token anonim & secret sesi anonim
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Shared secret Next.js Server -> Supabase Edge Functions
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

> **Penting:** Kredensial Wablas (`WABLAS_TOKEN`, `WABLAS_SECRET_KEY`) **tidak** ditaruh di `.env.local` maupun Vercel; simpan eksklusif di **Supabase Edge Functions Secrets**.

### 3. Migrasi Database, Seed & Bootstrap Admin
1. Jalankan 6 file di [`supabase/migrations/`](./supabase/migrations/) secara berurutan pada Supabase SQL Editor (atau `npx supabase db push`).
2. Jalankan [`supabase/seed.sql`](./supabase/seed.sql) untuk mengisi kategori awal dan pengaturan default.
3. Buat 1 user Admin di **Supabase → Authentication → Users**, lalu sisipkan profil Admin:
   ```sql
   INSERT INTO public.profiles (id, role, full_name, is_active)
   VALUES ('<USER_UID_ADMIN>', 'admin', 'Admin Rangkul SMK TJP', true);
   ```

### 4. Jalankan Server Pengembangan

```bash
npm run dev
```

Akses aplikasi pada `http://localhost:3000`.

---

## Deployment Produksi (Supabase + Vercel + Domain Sekolah)

Panduan rinci deployment Supabase Edge Functions, konfigurasi `pg_cron`, pengaturan environment Vercel (`sin1`), custom domain via Cloudflare DNS (`rangkul.smktjp.sch.id`), rotasi kunci, dan backup PITR tersedia di **[docs/PRODUCTION_READINESS.md](./docs/PRODUCTION_READINESS.md)**.

---

## Dokumentasi Lengkap

| Dokumen | Deskripsi |
| :--- | :--- |
| [PRD.md](./docs/PRD.md) | Product Requirements Document, personas, kebutuhan fungsional, workflow kasus, dan protokol darurat. |
| [ERD.md](./docs/ERD.md) | Entity Relationship Diagram (22 tabel), enum PostgreSQL, pemisahan domain data, dan konvensi migrasi. |
| [TECHNICAL_DESIGN.md](./docs/TECHNICAL_DESIGN.md) | Arsitektur sistem, enkripsi AES-256-GCM, alur anonim, upload bukti, Wablas outbox, dan RPC manajemen. |
| [SECURITY.md](./docs/SECURITY.md) | Threat model STRIDE, matriks RBAC/RLS 22 tabel, proteksi token anonim, headers, secrets & backup. |
| [API_SPECIFICATION.md](./docs/API_SPECIFICATION.md) | Spesifikasi endpoint REST (`/api/*`) dan Supabase Edge Functions. |
| [UI_UX_GUIDELINES.md](./docs/UI_UX_GUIDELINES.md) | Pedoman desain *trauma-informed*, palet warna resmi, tipografi Inter, dan struktur UI 4 role. |
| [TEST_PLAN.md](./docs/TEST_PLAN.md) | Strategi pengujian Vitest, integrasi RLS, keamanan, dan Playwright E2E. |
| [PRODUCTION_READINESS.md](./docs/PRODUCTION_READINESS.md) | Panduan deployment produksi (Vercel, Supabase Migrations/Secrets/`pg_cron`, Wablas, Cloudflare DNS, PITR). |
| [IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md) | Roadmap bertahap Milestone 0 s.d. Milestone 9 beserta gerbang verifikasi. |

---

## Status Milestone

| Milestone | Deskripsi | Status |
| :--- | :--- | :--- |
| **M0** | Analisis Kebutuhan, Arsitektur & Dokumentasi Lengkap | Selesai |
| **M1** | Scaffolding Project, Design Tokens & Primitif Keamanan/Kriptografi | Selesai |
| **M2** | Migrasi Database PostgreSQL (22 Tabel) & Kebijakan RLS | Selesai |
| **M3** | Autentikasi, RBAC & Modul Admin | Selesai |
| **M4** | Pengaduan Anonim, Token/Recovery, Tracking & Chat Anonim | Selesai |
| **M5** | Portal Siswa, Pengaduan Teridentifikasi & Konseling | Selesai |
| **M6** | Workspace Guru BK, Workflow Kasus, Darurat & Konseling Privat | Selesai |
| **M7** | Integrasi Wablas API v2 Outbox, Edge Functions & Malware Scan | Selesai |
| **M8** | Dashboard Manajemen (*k-Anonymity*) & Export Agregat | Selesai |
| **M9** | E2E Playwright, Security Audit & Kesiapan Produksi | Selesai |

---

## Perintah Pengujian & Verifikasi

```bash
npm run typecheck         # TypeScript strict check
npm run lint              # ESLint core-web-vitals + strict TS rules
npm run test              # Vitest unit, security audit & PGlite RLS integration tests
npm run build             # Build produksi Next.js
npm run test:e2e          # Playwright E2E tests (desktop 1280x800 & mobile 375x812)
```

---

## Kontribusi, Keamanan & Riwayat Rilis

- Kebijakan pelaporan celah keamanan: [SECURITY.md](./SECURITY.md)
- Panduan kontribusi & standar kualitas kode: [CONTRIBUTING.md](./CONTRIBUTING.md)
- Catatan perubahan & rilis: [CHANGELOG.md](./CHANGELOG.md)
