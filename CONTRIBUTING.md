# Panduan Kontribusi — Rangkul (SMK TJP Tuban)

Terima kasih telah berkontribusi menjaga keamanan dan kualitas platform **Rangkul — Ruang Aman dan Peduli Siswa**.

---

## 1. Persiapan Lingkungan Lokal

1. Fork/clone repositori `https://github.com/dhidhin/rangkul`.
2. Gunakan Node.js **v20+** (direkomendasikan **v24 LTS**).
3. Salin `.env.example` menjadi `.env.local` dan lengkapi kredensial Supabase proyek pengembangan Anda (**jangan pernah commit `.env.local`**).
4. Jalankan `npm install` dan `npm run dev`.

---

## 2. Aturan Wajib Keamanan & Arsitektur

Setiap *Pull Request* wajib mematuhi prinsip berikut:

- **Zero Secret Leak ke Client:** Komponen `"use client"` tidak boleh mengimpor `@/lib/env`, `@/lib/supabase/admin`, modul kriptografi server, atau mengakses `process.env` selain `NEXT_PUBLIC_*`.
- **Authorization Berlapis (RBAC + RLS):** Seluruh Route Handler baru wajib memakai `requireApiAuth(...)` atau `requireAnonymousSession(...)` dan menjaga kebijakan RLS PostgreSQL. Role `admin` tetap dilarang mengakses tabel kasus/identitas/konseling; role `management` hanya mengakses RPC agregat *k-anonymity* (`k >= 3`).
- **Validasi Server-Side Ketat:** Validasi seluruh input HTTP dengan schema `zod` di `src/lib/validations/`.
- **Bebas Data Sensitif di Issue/PR:** Dilarang menempelkan screenshot data siswa asli, nomor WhatsApp asli, atau token akses dalam deskripsi Issue/PR.
- **TypeScript Strict:** Pertahankan `strict: true` dan `noUncheckedIndexedAccess: true` tanpa pemakaian `any` yang tidak perlu.

---

## 3. Quality Gate Sebelum Mengajukan Pull Request

Pastikan seluruh perintah berikut lulus **100% (0 error, 0 skipped test)** sebelum mengajukan PR:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```

CI GitHub Actions di [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) akan memverifikasi ulang seluruh gerbang tersebut secara otomatis.
