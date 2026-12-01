# Production Deployment & Readiness Guide — Rangkul

Dokumen ini merangkum seluruh langkah verifikasi, konfigurasi rahasia (*secrets*), migrasi database, penjadwalan latar belakang, serta *runbook* operasional untuk menjalankan **Rangkul** di lingkungan produksi (**Vercel + Supabase + Wablas API v2**).

---

## 1. Prasyarat Infrastruktur

1. **Supabase Project** (region terdekat Indonesia, mis. `ap-southeast-1` Singapore).
2. **Vercel Project** terhubung ke repositori Next.js App Router (region deployment disetel ke `sin1` pada [vercel.json](../vercel.json)).
3. **Akun Wablas API v2** aktif (`WABLAS_TOKEN`, `WABLAS_SECRET_KEY`).
4. **Upstash Redis** (disarankan untuk deployment multi-instance/serverless agar rate limiter terdistribusi).
5. **Malware Scanner Endpoint** (mis. layanan ClamAV REST internal) untuk memindai lampiran bucket privat `report-evidence`.

---

## 2. Pembuatan & Pengaturan Environment Variables (Vercel)

Salin struktur dari [`.env.example`](../.env.example). Pastikan variabel sensitif **tidak** menggunakan awalan `NEXT_PUBLIC_`.

### Generate Kriptografi & Secret Server

```bash
# 1. Kunci enkripsi AES-256-GCM (32 byte Base64)
node -e "console.log(JSON.stringify({ k1: require('crypto').randomBytes(32).toString('base64') }))"

# 2. Pepper token anonim & secret sesi anonim (64 byte hex)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Shared secret komunikasi Next.js Server -> Supabase Edge Functions
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Simpan pada **Vercel Environment Variables (Encrypted)**:
- `NEXT_PUBLIC_APP_URL` = domain produksi (mis. `https://rangkul.sekolah.sch.id`)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_QUICK_EXIT_URL` = URL aman netral (default `https://www.wikipedia.org`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `ACTIVE_ENCRYPTION_KEY_ID` = `k1`
- `FIELD_ENCRYPTION_KEYS_JSON` = JSON kunci dari perintah di atas
- `ANONYMOUS_TOKEN_PEPPER`
- `ANONYMOUS_SESSION_SECRET`
- `INTERNAL_EDGE_SHARED_SECRET` (harus identik dengan secret pada Supabase Edge Functions)
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (opsional namun direkomendasikan)

---

## 3. Setup Database Supabase, RLS & Storage

Jalankan migrasi berurutan di proyek Supabase produksi:

```bash
supabase link --project-ref <PROJECT_REF>
supabase db push
```

Verifikasi bahwa:
1. Seluruh 6 file migrasi (`202611300001` s.d. `202611300006`) telah terekam bersih.
2. Seluruh **22 tabel inti** berstatus `ROW LEVEL SECURITY ENABLED`.
3. Private bucket `report-evidence` aktif dengan status **non-public**.
4. Jalankan data awal kategori pengaduan & pengaturan default dari `supabase/seed.sql` (sesuaikan akun admin/konselor awal sekolah).

---

## 4. Deploy Supabase Edge Functions, Secrets & `pg_cron`

### Set Supabase Secrets

```bash
supabase secrets set \
  WABLAS_TOKEN="..." \
  WABLAS_SECRET_KEY="..." \
  WABLAS_WEBHOOK_SECRET="..." \
  WABLAS_API_URL="https://wablas.com/api/v2/send-message" \
  MALWARE_SCANNER_ENDPOINT="https://scanner.internal/scan" \
  MALWARE_SCANNER_API_KEY="..." \
  INTERNAL_EDGE_SHARED_SECRET="..."
```

### Deploy 4 Edge Functions

```bash
supabase functions deploy process-notification-outbox --no-verify-jwt
supabase functions deploy dispatch-critical-alert --no-verify-jwt
supabase functions deploy wablas-webhook --no-verify-jwt
supabase functions deploy scan-attachment --no-verify-jwt
```

> Catatan: keempat fungsi melakukan verifikasi header secret (`x-internal-secret` / `x-wablas-signature`) secara ketat di dalam handler.

### Jadwal `pg_cron` (Database SQL Editor)

Aktifkan pemrosesan antrean outbox setiap 1 menit serta pemeriksaan SLA laporan kritis (`> 15 menit` belum direspons):

```sql
-- 1. Pemrosesan outbox notifikasi WhatsApp tiap menit
SELECT cron.schedule(
  'rangkul-process-outbox',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/process-notification-outbox',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret', '<INTERNAL_EDGE_SHARED_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 2. Eskalasi SLA laporan kritis tiap 2 menit
SELECT cron.schedule(
  'rangkul-critical-sla-check',
  '*/2 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/dispatch-critical-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-internal-secret', '<INTERNAL_EDGE_SHARED_SECRET>'
    ),
    body := '{"mode":"sla_sweep"}'::jsonb
  );
  $$
);
```

---

## 5. Strategi Backup, Point-in-Time Recovery (PITR) & Key Rotation

1. **Backup & PITR:** Aktifkan *Daily Backups* dan *Point-in-Time Recovery (PITR)* di dashboard Supabase (paket Pro+) agar pemulihan database dapat dilakukan ke detik tertentu tanpa kehilangan *audit trail*.
2. **Rotasi Kunci Enkripsi AES-256-GCM (`FIELD_ENCRYPTION_KEYS_JSON`):**
   - Tambahkan entri kunci baru (mis. `"k2": "<base64-key>"`) tanpa menghapus `"k1"`.
   - Ubah `ACTIVE_ENCRYPTION_KEY_ID=k2` di Vercel lalu redeploy.
   - Data lama berlabel `k1` tetap terbaca otomatis oleh `decryptSensitiveField()`, sementara data baru terenkripsi dengan `k2`.

---

## 6. Custom Domain Sekolah via Cloudflare DNS (`rangkul.smktjp.sch.id`)

1. Tambahkan domain `rangkul.smktjp.sch.id` di **Vercel → Settings → Domains** dan salin target **CNAME** dari Vercel.
2. Di **Cloudflare DNS → Records**, buat record `CNAME` untuk subdomain `rangkul` mengarah ke target Vercel dengan status **Proxy: DNS only (awan abu-abu)** agar SSL Vercel terbit otomatis tanpa konflik redirect.
3. Ubah `NEXT_PUBLIC_APP_URL` di **Vercel Environment Variables** menjadi `https://rangkul.smktjp.sch.id` *(tanpa `/` di akhir)* lalu **Redeploy** agar validasi CSRF/Origin mengizinkan domain baru.
4. Perbarui **Site URL** dan tambahkan `https://rangkul.smktjp.sch.id/**` pada **Redirect URLs** di **Supabase → Authentication → URL Configuration**.

---

## 7. Checklist Quality Gate & Smoke Test Pasca-Deploy

1. Jalankan gerbang penuh secara lokal / CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)):
   - `npm run typecheck`
   - `npm run lint`
   - `npm run test` (unit + audit keamanan + integrasi RLS PostgreSQL PGlite)
   - `npm run build`
   - `npm run test:e2e` (Playwright desktop `1280x800` & mobile `375x812`)
2. Uji langsung endpoint `GET https://<domain>/api/health` → status `200 OK`, header `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Content-Security-Policy`, dan tanpa header `X-Powered-By`.
3. Masuk ke portal Admin → jalankan tombol **Test Koneksi Wablas** untuk memverifikasi pesan masuk tanpa membocorkan credential.
4. Uji end-to-end staging lintas-role lengkap (`T-E2E-01` s.d. `T-E2E-05`) menggunakan akun uji sekolah pada environment staging sebelum *go-live*.
