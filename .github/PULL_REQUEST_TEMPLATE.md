## Ringkasan Perubahan

<!-- Jelaskan secara singkat apa yang diubah dan alasannya -->

## Jenis Perubahan

- [ ] Fitur baru / peningkatan UX
- [ ] Perbaikan bug
- [ ] Hardening keamanan / RLS / validasi
- [ ] Dokumentasi / konfigurasi CI & deployment

## Checklist Keamanan & Kualitas

- [ ] Tidak ada secret server atau `process.env` non-publik di komponen `"use client"`.
- [ ] Endpoint API baru terlindungi `requireApiAuth(...)` atau `requireAnonymousSession(...)` dan menjaga kebijakan RLS PostgreSQL.
- [ ] Tidak ada data pribadi siswa (PII), kronologi nyata, atau token akses di dalam kode maupun screenshot PR.
- [ ] `npm run typecheck` lolos (`0` error).
- [ ] `npm run lint` lolos (`0` error).
- [ ] `npm run test` (unit + security audit + integrasi PGlite RLS) lolos penuh.
- [ ] `npm run build` dan `npm run test:e2e` lolos penuh.
