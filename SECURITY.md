# Kebijakan Keamanan (Security Policy) — Rangkul

**Rangkul — SMK TJP Tuban** menangani laporan perundungan, kekerasan, data siswa, dan catatan konseling yang sangat sensitif. Menjaga kerahasiaan data pelapor dan korban adalah prioritas tertinggi.

---

## Melaporkan Kerentanan Keamanan

**JANGAN membuka GitHub Issue publik untuk celah keamanan.**

Jika Anda menemukan potensi kerentanan (bypass RLS/RBAC, kebocoran kunci/token, celah CSRF/XSS, IDOR, atau eksposur metadata pelapor anonim):

1. Laporkan secara **privat** melalui tab **Security → Advisories → Report a vulnerability** di repositori GitHub `dhidhin/rangkul` atau hubungi langsung pengelola/administrator IT **SMK TJP Tuban**.
2. Sertakan deskripsi singkat, dampak potensial, dan langkah reproduksi menggunakan **data uji sintetis saja**.
3. **Dilarang keras** mengakses, menyalin, atau memublikasikan data pribadi siswa (PII), isi laporan asli, kredensial (`SUPABASE_SERVICE_ROLE_KEY`, `WABLAS_TOKEN`, kunci enkripsi), maupun metadata kasus nyata saat menguji atau melapor.

---

## Arsitektur & Standar Keamanan Proyek

Rangkul menerapkan pertahanan berlapis (*defense-in-depth*):
- **Row-Level Security (RLS)** aktif pada seluruh 22 tabel PostgreSQL.
- **Enkripsi AES-256-GCM** untuk kronologi, pihak terlibat, catatan konseling, dan isi pesan sensitif.
- **Pelaporan Anonim Tanpa Login** berbasis `HMAC-SHA256` (`timingSafeEqual`), lockout brute-force, rotasi token via *recovery code*, serta nol pencatatan IP/User-Agent.
- **Fail-Closed Media Evidence** dengan validasi magic bytes, pembersihan metadata EXIF, dan Signed URL 60 detik hanya untuk lampiran berstatus `scan_status = 'clean'`.
- **Audit Keamanan Otomatis** pada [`tests/unit/security-hardening-audit.test.ts`](./tests/unit/security-hardening-audit.test.ts) dan [`docs/SECURITY.md`](./docs/SECURITY.md).
