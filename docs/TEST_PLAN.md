# Test Plan & Verification Strategy — Rangkul

**Tooling:** Vitest (Unit & Integration), Playwright (E2E & Accessibility), TypeScript (`tsc --noEmit`), ESLint, Supabase RLS Verification Suite.

---

## 1. Piramida Pengujian

1. **Static Analysis (Setiap Perubahan):** `tsc --noEmit` (strict mode) + `npm run lint` tanpa error/warning kritis.
2. **Unit Tests — Vitest (`tests/unit/`):** Menguji fungsi murni, validasi Zod, kriptografi AES-256-GCM, token/hash anonim, state machine kasus, redaksi template WhatsApp, backoff matematika, dan validasi magic-bytes file.
3. **Integration & RLS Security Tests (`tests/integration/`):** Menguji Route Handlers, kebijakan RLS PostgreSQL per role (positif & negatif), RPC *k-anonymity* manajemen, dan fallback outbox Wablas.
4. **End-to-End Tests — Playwright (`tests/e2e/`):** Menguji alur nyata di browser desktop & mobile viewport (`375x812`) untuk keempat role dan pelapor anonim.

---

## 2. Matriks Skenario Uji Wajib

### 2.1 Kriptografi & Pengaduan Anonim (`T-ANON-*`)
- `T-ANON-01`: Pembuatan laporan anonim menghasilkan `report_number` valid, `access_token` (256-bit), dan `recovery_code` (128-bit); database hanya menyimpan `token_hash` & `recovery_code_hash` dan **tidak** membuat baris di `report_identities`.
- `T-ANON-02`: Verifikasi `HMAC-SHA256` dengan `timingSafeEqual` lulus untuk kredensial benar, gagal seragam (`401`) untuk token salah atau nomor laporan tidak ada.
- `T-ANON-03`: Kegagalan beruntun `>= 5` kali mengunci `anonymous_access.locked_until` selama 15 menit; permintaan selama terkunci ditolak meski token benar.
- `T-ANON-04`: Token kedaluwarsa (`expires_at < now()`) atau dicabut (`revoked_at IS NOT NULL`) ditolak.
- `T-ANON-05`: Pemulihan dengan `recovery_code` menaikkan `token_version`, membatalkan cookie sesi lama seketika, dan menghasilkan pasangan token baru.
- `T-ANON-06`: Rute `/api/anonymous/*` dipastikan tidak menyimpan IP address/User-Agent ke DB maupun log.

### 2.2 Enkripsi Kolom Sensitif (`T-CRYPTO-*`)
- `T-CRYPTO-01`: Roundtrip enkripsi/dekripsi AES-256-GCM menghasilkan plaintext identik; IV berbeda di setiap pemanggilan untuk input sama.
- `T-CRYPTO-02`: Modifikasi 1 bit pada auth tag atau ciphertext melempar error integritas.
- `T-CRYPTO-03`: Rotasi kunci (`k1` → `k2`) tetap dapat mendekripsi record lama berlabel `k1` sambil mengenkripsi record baru dengan `k2`.

### 2.3 RBAC & Database RLS Negative Testing (`T-RLS-*`)
- `T-RLS-01`: Role `admin` melakukan query langsung ke `reports`, `report_identities`, `case_notes`, `case_messages`, `counseling_sessions`, `counseling_records`, dan `anonymous_access` → **seluruhnya harus 0 baris / ditolak RLS**.
- `T-RLS-02`: Role `student` mencoba membaca laporan teridentifikasi milik siswa lain (IDOR) → **0 baris / `403`/`404`**.
- `T-RLS-03`: Role `student` mencoba membaca `case_notes` atau `counseling_records` → **ditolak total**.
- `T-RLS-04`: Role `counselor` B mencoba membaca `counseling_records` milik `counselor` A (bukan miliknya) → **ditolak total**.
- `T-RLS-05`: Role `management` mencoba query langsung `reports` → **ditolak**; memanggil RPC `get_management_class_stats` saat suatu kelas hanya memiliki 1–2 laporan → baris tersebut otomatis tergabung ke bucket `Lainnya (< 3 laporan)`.
- `T-RLS-06`: Percobaan `UPDATE` atau `DELETE` pada `audit_logs`, `case_status_history`, atau `notification_logs` → ditolak oleh trigger PostgreSQL.

### 2.4 Case Workflow & Jalur Darurat (`T-CASE-*`)
- `T-CASE-01`: Transisi status valid (`submitted` → `reviewing` → `accepted` → `in_progress` → `resolved` → `closed`) berhasil dan selalu menulis baris baru ke `case_status_history`.
- `T-CASE-02`: Transisi tidak valid (mis. `submitted` langsung ke `closed`) atau `rejected` tanpa alasan ditolak `422`.
- `T-CASE-03`: Laporan `is_emergency = true` otomatis berurgensi `critical`, memicu panggilan langsung `dispatch-critical-alert` + entri outbox prioritas `100`.

### 2.5 Wablas Integration & Redaksi (`T-WA-*`)
- `T-WA-01`: Seluruh template pesan untuk 5 event (laporan baru, laporan kritis, pesan baru siswa, jadwal konseling, tindak lanjut) lolos pemeriksaan otomatis: **tidak mengandung** nama siswa, isi kronologi, lokasi detail, atau URL bukti.
- `T-WA-02`: Simulasi Wablas API mengembalikan HTTP `500` atau timeout saat pembuatan laporan → endpoint pembuatan laporan tetap mengembalikan `201 Created` dan laporan tersimpan lengkap.
- `T-WA-03`: Worker outbox menghitung exponential backoff (1m, 2m, 4m, 8m, 16m) dan berhenti di `dead_letter` setelah `attempt_count = 5`.
- `T-WA-04`: `wablas-webhook` memperbarui `notification_logs` menjadi `delivered`/`read` secara idempoten.

### 2.6 Upload Bukti & Malware Scan (`T-FILE-*`)
- `T-FILE-01`: File `.exe` atau `.svg` yang diganti ekstensi menjadi `.jpg` ditolak oleh pemeriksaan magic bytes.
- `T-FILE-02`: File `> 10 MB` atau lampiran ke-6 pada satu laporan ditolak `400`/`413`.
- `T-FILE-03`: Upload JPEG berisi tag GPS EXIF → hasil yang tersimpan di Storage bersih dari metadata EXIF.
- `T-FILE-04`: Request Signed URL untuk lampiran berstatus `pending` atau `infected` ditolak (`409` fail-closed); lampiran `clean` mengembalikan Signed URL berdurasi 60 detik dan mencatat `audit_logs`.

### 2.7 End-to-End Playwright (`T-E2E-*`)
- `T-E2E-01`: Alur lengkap Pelapor Anonim (kirim laporan → simpan token → lacak status → kirim pesan → pulihkan via recovery code) pada viewport mobile `375x812`.
- `T-E2E-02`: Alur Siswa Teridentifikasi (login → buat laporan → lihat jadwal konseling → chat konselor).
- `T-E2E-03`: Alur Guru BK (login → triase laporan baru → ubah urgensi → tulis catatan internal → balas chat → jadwalkan konseling → isi rekam konseling privat → selesaikan kasus).
- `T-E2E-04`: Alur Admin (kelola kategori & master kelas → verifikasi halaman laporan kasus tidak tersedia & API kasus mengembalikan `403`).
- `T-E2E-05`: Alur Management (lihat grafik statistik & unduh CSV agregat).

---

## 3. Quality Gate per Milestone

Setiap milestone **tidak boleh** dinyatakan selesai sebelum seluruh poin berikut terpenuhi:
1. `npm run typecheck` (`tsc --noEmit`) lulus dengan 0 error.
2. `npm run lint` lulus dengan 0 error.
3. `npm run test:unit` (dan test integrasi terkait milestone) seluruhnya lulus tanpa *skipped/relaxed assertions*.
4. Tidak ada secret/credential di kode client maupun output log.
5. Dokumentasi terkait diperbarui bila ada penyesuaian kontrak.
6. Laporan hasil perubahan file & output pengujian disampaikan ke pengguna untuk persetujuan lanjut.
