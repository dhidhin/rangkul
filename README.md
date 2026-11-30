# Rangkul — Ruang Aman dan Peduli Siswa

> **Berani Bercerita, Aman Terlindungi**

**Rangkul** (*Student SafeCare*) adalah platform web pengaduan perundungan (*bullying*), kekerasan, perlindungan siswa, dan layanan konseling sekolah yang dirancang untuk penggunaan produksi di lingkungan sekolah.

---

## Fitur Utama per Role

- **Siswa & Pelapor Publik (`student` & anonim tanpa login):**
  - Pengaduan anonim tanpa wajib login (nomor laporan unik, token akses 256-bit, dan kode pemulihan 128-bit yang hanya disimpan dalam bentuk hash).
  - Pengaduan teridentifikasi, unggah bukti aman, pelacakan status kasus, chat rahasia dengan Guru BK, jadwal konseling, informasi perlindungan siswa, dan tombol *Keluar Cepat (Quick Exit)*.
- **Guru BK / Konselor (`counselor`):**
  - Dashboard triase laporan, verifikasi & penilaian urgensi (`low`, `medium`, `high`, `critical`), penugasan kasus, pengelolaan bukti (Signed URL 60 detik fail-closed), catatan penanganan internal, chat siswa, jadwal & catatan konseling privat, riwayat kasus, serta protokol penanganan darurat.
- **Admin (`admin`):**
  - Manajemen master siswa, guru, kelas, kategori, akun pengguna, pengaturan sistem, konfigurasi non-rahasia Wablas, dan audit log teknis — **tanpa akses baca ke isi laporan, identitas pelapor, bukti, chat, maupun catatan konseling**.
- **Manajemen Sekolah (`management`):**
  - Dashboard statistik agregat (kategori, kelas dengan proteksi *k-anonymity* `k >= 3`, tren, tingkat penyelesaian, evaluasi SLA waktu respons) serta export laporan agregat CSV/PDF.

---

## Tech Stack

- **Frontend & Server Layer:** Next.js (App Router), TypeScript strict mode, Tailwind CSS, shadcn/ui, Lucide Icons, React Hook Form, Zod.
- **Backend & Data Platform:** Supabase (PostgreSQL + RLS, Auth SSR, Private Storage, Realtime, Edge Functions).
- **Notifikasi WhatsApp:** Wablas API v2 (`POST https://wablas.com/api/v2/send-message`) via pola transactional outbox + jalur cepat darurat `critical`.
- **Testing & Deployment:** Vitest, Playwright, Vercel.

---

## Dokumentasi Arsitektur & Spesifikasi

| Dokumen | Deskripsi |
| :--- | :--- |
| [PRD.md](./docs/PRD.md) | Product Requirements Document, personas, kebutuhan fungsional, workflow kasus, dan protokol darurat. |
| [ERD.md](./docs/ERD.md) | Entity Relationship Diagram (22 tabel), enum PostgreSQL, pemisahan domain data, dan konvensi migrasi. |
| [TECHNICAL_DESIGN.md](./docs/TECHNICAL_DESIGN.md) | Arsitektur sistem, enkripsi AES-256-GCM, alur anonim, upload bukti, Wablas outbox, dan RPC manajemen. |
| [SECURITY.md](./docs/SECURITY.md) | Threat model STRIDE, matriks RBAC/RLS 22 tabel, proteksi token anonim, headers, secrets & backup. |
| [API_SPECIFICATION.md](./docs/API_SPECIFICATION.md) | Spesifikasi endpoint REST (`/api/*`) dan Supabase Edge Functions. |
| [UI_UX_GUIDELINES.md](./docs/UI_UX_GUIDELINES.md) | Pedoman desain *trauma-informed*, palet warna resmi, tipografi Inter, dan struktur UI 4 role. |
| [TEST_PLAN.md](./docs/TEST_PLAN.md) | Strategi pengujian Vitest, integrasi RLS, keamanan, dan Playwright E2E. |
| [PRODUCTION_READINESS.md](./docs/PRODUCTION_READINESS.md) | Panduan deployment produksi (Vercel, Supabase Migrations/Secrets/`pg_cron`, Wablas, PITR & key rotation). |
| [IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md) | Roadmap bertahap Milestone 0 s.d. Milestone 9 beserta gerbang verifikasi. |

---

## Konfigurasi Environment

Salin [`.env.example`](./.env.example) menjadi `.env.local` sebelum memulai pengembangan pada Milestone 1.  
Kredensial Wablas (`WABLAS_TOKEN` dan `WABLAS_SECRET_KEY`) **tidak boleh** disimpan di environment browser atau kode frontend; simpan eksklusif di **Supabase Secrets**.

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
