# Product Requirements Document (PRD) — Rangkul

**Nama Produk:** Rangkul — Ruang Aman dan Peduli Siswa (Student SafeCare)  
**Tagline:** *Berani Bercerita, Aman Terlindungi*  
**Versi Dokumen:** 1.0.0  
**Status:** Milestone 0 — Baseline Arsitektur  
**Target Pengguna:** Sekolah Menengah (SMP/SMA/SMK) di Indonesia  

---

## 1. Ringkasan Eksekutif & Visi

### 1.1 Latar Belakang
Perundungan (*bullying*), kekerasan fisik maupun verbal, pelecehan, serta tekanan psikososial di lingkungan sekolah sering kali tidak terlaporkan karena siswa takut akan pembalasan, stigma sosial, ketidakjelasan alur pelaporan, serta kekhawatiran akan kerahasiaan identitas mereka. Di sisi lain, Guru Bimbingan dan Konseling (BK) memerlukan sistem triase kasus yang terstruktur, terdokumentasi dengan aman, dan terpisah secara ketat antara data administratif TI, data pelapor, kronologi kasus, dan catatan konseling privat.

### 1.2 Visi Produk
Menyediakan platform perlindungan siswa (*Student SafeCare*) bertaraf produksi yang aman, empatik, responsif (*mobile-first*), dan mematuhi prinsip perlindungan data pribadi (UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi / UU PDP) serta regulasi pencegahan dan penanganan kekerasan di lingkungan satuan pendidikan (Permendikbudristek No. 46 Tahun 2023).

### 1.3 Nilai Utama
- **Aman & Terlindungi:** Pemisahan ketat identitas pelapor, data kasus, dan catatan konseling; enkripsi tingkat kolom; kontrol akses berbasis database (PostgreSQL RLS).
- **Ramah & Tidak Mengintimidasi:** Antarmuka *trauma-informed* dengan bahasa suportif, alur bertahap, serta fitur *Keluar Cepat (Quick Exit)*.
- **Akuntabel & Responsif:** Jejak audit lengkap untuk setiap perubahan status, protokol darurat untuk kasus kritis, dan notifikasi WhatsApp teredaksi (tanpa membocorkan data sensitif).

---

## 2. Pengguna, Role & Batasan Akses

Platform mendefinisikan **4 role utama** yang ditegakkan pada lapisan autentikasi, API server, dan PostgreSQL Row Level Security (RLS), ditambah **alur publik anonim** tanpa akun:

| Role / Aktor | Deskripsi | Ruang Lingkup Utama | Batasan Tegas (Hard Boundaries) |
| :--- | :--- | :--- | :--- |
| **Siswa (`student`)** | Siswa terdaftar dengan akun sekolah, serta siswa pelapor anonim tanpa login. | Membuat laporan (anonim/teridentifikasi), melacak status, chat rahasia dengan Guru BK, melihat & mengajukan jadwal konseling, membaca materi perlindungan siswa. | Hanya melihat laporan teridentifikasi miliknya atau laporan anonim yang diakses via token sah. Tidak pernah melihat catatan internal Guru BK (`case_notes`) atau catatan konseling privat (`counseling_records`). |
| **Guru BK / Konselor (`counselor`)** | Tenaga Bimbingan & Konseling yang menangani kasus dan sesi konseling. | Triase laporan masuk, verifikasi, penilaian urgensi, penugasan kasus, pengelolaan bukti, catatan penanganan internal, chat siswa, manajemen jadwal & rekam konseling privat, penyelesaian kasus. | Tidak dapat mengubah master data sistem/akun atau menghapus log audit. Akses catatan konseling privat (`counseling_records`) terbatas pada konselor pemilik sesi atau konselor penerima alih tugas resmi. |
| **Admin (`admin`)** | Operator TI / Tata Usaha pengelola data master dan infrastruktur teknis. | CRUD master siswa, guru, kelas, kategori pengaduan; manajemen akun & aktivasi role; konfigurasi non-rahasia Wablas; pengaturan sistem; audit log teknis & log pengiriman notifikasi. | **DILARANG KERAS** membaca isi laporan, kronologi, identitas pelapor, bukti lampiran, pesan chat kasus, maupun catatan konseling. |
| **Manajemen (`management`)** | Kepala Sekolah / Wakil Kepala Sekolah bidang Kesiswaan. | Dashboard statistik agregat (kategori, kelas dengan proteksi *k-anonymity*, tren bulanan, tingkat penyelesaian, evaluasi SLA waktu respons), export laporan agregat CSV/PDF. | **TIDAK DAPAT** mengakses laporan individual, identitas pelapor, bukti, chat, atau catatan konseling. Seluruh data kelas dengan jumlah laporan `< 3` disupresi/dikelompokkan agar tidak terjadi re-identifkasi. |

---

## 3. Kebutuhan Fungsional (Functional Requirements)

### 3.1 Modul Siswa & Pelapor Publik (`FR-STU` & `FR-ANON`)

| ID | Kebutuhan | Prioritas | Detail Penerimaan |
| :--- | :--- | :--- | :--- |
| `FR-STU-01` | Dashboard Siswa | Must | Menampilkan ringkasan laporan teridentifikasi milik siswa, jadwal konseling mendatang, notifikasi pesan baru dari Guru BK, serta pintasan cepat buat laporan & pusat informasi perlindungan siswa. |
| `FR-STU-02` | Pengaduan Teridentifikasi | Must | Siswa terautentikasi dapat membuat laporan dengan identitas tertaut di tabel terpisah (`report_identities`), memilih kategori, kronologi, tanggal/lokasi kejadian, pihak terlibat, kelas terkait (opsional), persetujuan (*consent*), dan unggah bukti. |
| `FR-ANON-01` | Pengaduan Anonim Tanpa Login | Must | Tersedia di rute publik tanpa wajib login. Tidak membuat atau menautkan `profile_id` / `student_id`. Menghasilkan `report_number` unik non-sekuensial (`RNK-YYYYMM-XXXXXX`), `access_token` acak (256-bit), dan `recovery_code` (128-bit hex format `XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX`) yang hanya ditampilkan satu kali. |
| `FR-ANON-02` | Penyimpanan Hash & Lifecycle Token | Must | Server hanya menyimpan `HMAC-SHA256` dari token dan recovery code pada `anonymous_access`. Mendukung masa kedaluwarsa (default 90 hari sejak laporan dibuat/diperbarui), rotasi token melalui `recovery_code`, dan pencabutan token (*revocation*). |
| `FR-ANON-03` | Pelacakan & Chat Anonim | Must | Pelapor anonim masuk menggunakan `report_number` + `access_token`, diverifikasi server-side dengan proteksi brute-force & rate limiting. Dapat melihat status terbaru, timeline penanganan publik, serta mengirim/menerima pesan rahasia dengan Guru BK tanpa mengungkap identitas. |
| `FR-ANON-04` | Transparansi Batasan Anonimitas | Must | UI pengaduan anonim wajib menampilkan pemberitahuan jujur sebelum pengiriman bahwa anonimitas aplikasi tidak dapat melindungi metadata di luar kontrol aplikasi (mis. pemantauan jaringan Wi-Fi sekolah, perangkat bersama, atau konten bukti/tulisan yang secara implisit mengidentifikasi pelapor). |
| `FR-STU-03` | Kategori, Kronologi, Lokasi & Tanggal | Must | Pemilihan kategori dari master `categories`, input kronologi terstruktur, tanggal/perkiraan waktu kejadian, lokasi kejadian, serta opsional pihak terlibat (`victim`, `witness`, `perpetrator`) dengan label peran. |
| `FR-STU-04` | Upload Bukti Aman | Must | Mendukung unggah hingga 5 file per laporan (maks 10 MB/file) untuk format gambar (`JPEG`, `PNG`, `WEBP`), dokumen (`PDF`), dan audio (`MP3`, `M4A`, `WAV`). Gambar dibersihkan metadata EXIF-nya; seluruh file dipindai sebelum dapat dibuka konselor. |
| `FR-STU-05` | Jadwal Konseling Siswa | Must | Siswa teridentifikasi dapat melihat jadwal konseling yang dibuat Guru BK maupun mengajukan permintaan sesi konseling (`tatap muka` atau `daring`). |
| `FR-STU-06` | Informasi Perlindungan Siswa | Must | Halaman statis/dinamis yang memuat definisi bentuk kekerasan/bullying, hak siswa, prosedur penanganan sekolah, jaminan kerahasiaan, dan kontak darurat nasional/internal. |
| `FR-STU-07` | Tombol Keluar Cepat (*Quick Exit*) | Should | Tombol permanen pada header portal siswa & pelapor anonim untuk mengarahkan tab secara instan ke situs netral (mis. portal belajar/halaman kosong aman) apabila ada orang lain mendekat ke layar siswa. |

### 3.2 Modul Guru BK / Konselor (`FR-CSL`)

| ID | Kebutuhan | Prioritas | Detail Penerimaan |
| :--- | :--- | :--- | :--- |
| `FR-CSL-01` | Dashboard Pengaduan & Triase | Must | Menampilkan KPI antrean (laporan baru, laporan kritis aktif, pesan belum dibaca, konseling hari ini, pelanggaran SLA). |
| `FR-CSL-02` | Daftar Laporan Masuk & Filter | Must | Daftar kasus dengan filter status, urgensi, kategori, status penugasan, dan tipe pelapor (Anonim / Teridentifikasi). |
| `FR-CSL-03` | Verifikasi & Penilaian Urgensi | Must | Konselor dapat meninjau laporan (`submitted` → `reviewing` → `accepted`/`rejected`), menetapkan atau menyesuaikan `urgency_level` (`low`, `medium`, `high`, `critical`) beserta alasan yang tercatat di audit. |
| `FR-CSL-04` | Penugasan Kasus | Must | Menugaskan konselor penanggung jawab utama (`is_primary = true`) maupun konselor pendamping melalui `case_assignments` dengan riwayat perubahan penugasan. |
| `FR-CSL-05` | Detail Kronologi & Pihak Terlibat | Must | Menampilkan kronologi terdekripsi, lokasi, waktu, pihak terkait, serta informasi pelapor (hanya jika `is_anonymous = false`; untuk anonim menampilkan badge "Pelapor Anonim"). |
| `FR-CSL-06` | Pengelolaan Bukti Aman | Must | Menampilkan status pemindaian malware (`pending`, `clean`, `infected`, `scan_failed`). File hanya dapat diunduh/dilihat melalui Signed URL berdurasi 60 detik apabila berstatus `clean`. |
| `FR-CSL-07` | Catatan Penanganan Internal | Must | Ruang catatan internal konselor (`case_notes`) yang secara visual dipisahkan tegas dari tab Chat Siswa agar tidak tertukar. |
| `FR-CSL-08` | Chat Rahasia dengan Siswa | Must | Komunikasi dua arah real-time (untuk siswa teridentifikasi) atau terenkripsi via sesi aman (untuk pelapor anonim) dengan penanda waktu dan status baca. |
| `FR-CSL-09` | Jadwal & Catatan Konseling Privat | Must | Membuat, mengubah, menyelesaikan, atau membatalkan `counseling_sessions`, serta mencatat asesmen, ringkasan sesi, rencana tindak lanjut, dan risiko pada `counseling_records` (terenkripsi dan privat per konselor pemilik). |
| `FR-CSL-10` | Riwayat Penanganan & Penyelesaian | Must | Menampilkan timeline lengkap `case_status_history` (aktor, waktu, status lama/baru, catatan), serta alur penyelesaian kasus (`resolved` → `closed`) dengan ringkasan resolusi. |

### 3.3 Modul Admin (`FR-ADM`)

| ID | Kebutuhan | Prioritas | Detail Penerimaan |
| :--- | :--- | :--- | :--- |
| `FR-ADM-01` | Manajemen Siswa, Guru & Kelas | Must | CRUD data `classes`, `students` (NISN/NIS, kelas, status aktif), dan `teachers` (NIP/NUPTK, spesialisasi BK, nomor WhatsApp dinas untuk notifikasi). |
| `FR-ADM-02` | Manajemen Kategori Pengaduan | Must | CRUD `categories` (nama, kode, deskripsi ramah siswa, default urgensi, urutan tampil, aktif/nonaktif). |
| `FR-ADM-03` | Manajemen Akun & Role | Must | Mengundang/membuat akun pengguna, menetapkan role (`student`, `counselor`, `admin`, `management`), menonaktifkan akun, dan memaksa reset sesi. |
| `FR-ADM-04` | Konfigurasi Wablas & Pengaturan Sistem | Must | Mengelola parameter non-rahasia pada `system_settings` (mis. toggle fitur WhatsApp, SLA target menit, jam piket, masa berlaku token anonim, batas ukuran file, nomor hotline darurat) dan menguji koneksi Wablas tanpa menampilkan `WABLAS_TOKEN` atau `WABLAS_SECRET_KEY` di UI/API response. |
| `FR-ADM-05` | Audit Log Teknis & Log Notifikasi | Must | Melihat log perubahan konfigurasi, manajemen akun, dan status pengiriman `notification_logs` tanpa akses ke isi kasus/PII pelapor. |

### 3.4 Modul Manajemen (`FR-MGT`)

| ID | Kebutuhan | Prioritas | Detail Penerimaan |
| :--- | :--- | :--- | :--- |
| `FR-MGT-01` | Dashboard Statistik Eksekutif | Must | Ringkasan total pengaduan, proporsi kasus terbuka vs selesai, rata-rata waktu respons pertama (*First Response Time*), dan rata-rata waktu penyelesaian (*Resolution Time*). |
| `FR-MGT-02` | Statistik Kategori & Kelas (k-Anonymity) | Must | Grafik pengaduan per kategori dan per kelas. Breakdown berdasarkan kelas wajib menerapkan ambang batas *k-anonymity* (`k >= 3`): kelas dengan `< 3` laporan pada periode filter digabungkan ke kategori *"Lainnya (< 3 laporan)"* untuk mencegah pelacakan identitas pelapor/korban. |
| `FR-MGT-03` | Tren Pengaduan & Penyelesaian | Must | Grafik deret waktu mingguan/bulanan jumlah laporan masuk vs selesai serta tingkat kepatuhan SLA per tingkat urgensi. |
| `FR-MGT-04` | Export Laporan Agregat | Must | Unduh ringkasan statistik dalam format CSV dan PDF terformat yang bebas data personal maupun detail kasus individual. |

---

## 4. Alur Kasus & Protokol Penanganan Darurat

### 4.1 Siklus Status Kasus (`report_status`)
Seluruh perubahan status wajib melewati state machine tervalidasi di server dan dicatat secara otomatis ke `case_status_history` beserta `changed_by_profile_id` dan alasan perubahan.

| Status | Arti | Aktor Pemicu | Transisi Diizinkan Berikutnya |
| :--- | :--- | :--- | :--- |
| `submitted` | Laporan baru masuk, menunggu peninjauan awal. | Pelapor / Sistem | `reviewing`, `accepted`, `rejected` |
| `reviewing` | Guru BK sedang memverifikasi kelengkapan & urgensi laporan. | Counselor | `accepted`, `in_progress`, `rejected` |
| `accepted` | Laporan terverifikasi dan diterima untuk ditangani. | Counselor | `in_progress`, `follow_up`, `rejected` |
| `in_progress` | Investigasi, pendampingan, atau mediasi sedang berjalan. | Counselor | `follow_up`, `resolved` |
| `follow_up` | Penanganan inti selesai; pemantauan berkala kondisi siswa/pelaksanaan sanksi. | Counselor | `in_progress`, `resolved`, `closed` |
| `resolved` | Kasus telah diselesaikan dan terdokumentasi ringkasan akhirnya. | Counselor | `closed`, `follow_up` (bila kambuh) |
| `closed` | Kasus ditutup secara administratif dan diarsipkan. | Counselor | `in_progress` (reopen dengan alasan tercatat) |
| `rejected` | Laporan tidak valid / duplikat / di luar kewenangan (wajib disertai alasan). | Counselor | `reviewing` (bila diajukan ulang/koreksi) |

### 4.2 Tingkat Urgensi (`urgency_level`)
- **`low`:** Insiden ringan non-fisik tanpa ancaman berulang; SLA respons awal maksimal 48 jam kerja.
- **`medium`:** Perundungan verbal/sosial berulang atau konflik antar-siswa; SLA respons awal maksimal 24 jam.
- **`high`:** Ancaman serius, perundungan siber berat, kekerasan fisik ringan-sedang, atau tekanan psikologis signifikan; SLA respons awal maksimal 4 jam.
- **`critical`:** Kekerasan fisik berat, kekerasan seksual, ancaman bunuh diri / melukai diri sendiri, atau bahaya aktif langsung; **SLA respons awal maksimal 15 menit**.

### 4.3 Workflow Penanganan Darurat (`critical`)
1. Pada formulir pengaduan, bila siswa memilih indikator *"Sedang dalam bahaya langsung / butuh bantuan segera"* atau memilih kategori berurgensi `critical`, UI langsung memunculkan **Kartu Bantuan Darurat** (tombol panggil/WhatsApp Guru BK Piket, Layanan SAPA 129 KemenPPPA, dan Layanan Darurat 110) *sebelum dan sesudah* pengiriman.
2. Saat laporan `critical` tersimpan di database:
   - Server secara asinkron (fire-and-forget aman, tidak memblokir respons HTTP pelapor) langsung memanggil Edge Function `dispatch-critical-alert` untuk mengirim WhatsApp ke seluruh Guru BK piket yang aktif **tanpa menunggu siklus polling antrean (`notification_outbox`) reguler**.
   - Secara paralel, event tetap ditulis ke `notification_outbox` berprioritas tertinggi (`priority = 100`) sebagai mekanisme fallback/retry apabila panggilan langsung gagal.
   - Supabase Realtime menyiarkan peringatan instan pada dashboard seluruh `counselor` aktif.
3. Jika dalam **15 menit** laporan `critical` belum berubah status dari `submitted` atau belum ditugaskan, scheduler memicu notifikasi eskalasi ke Koordinator BK / Wakil Kesiswaan (tanpa mengirim isi kronologi atau identitas korban via WhatsApp).

---

## 5. Integrasi WhatsApp (Wablas API v2)

### 5.1 Kejadian Pemicu Notifikasi
1. **Laporan Baru (`new_report`):** Notifikasi ke Guru BK piket bahwa ada laporan baru masuk (hanya memuat nomor laporan, kategori umum, tingkat urgensi, dan tautan aman dashboard).
2. **Laporan Kritis (`critical_report`):** Peringatan prioritas darurat langsung + fallback outbox.
3. **Pesan Baru dari Siswa (`new_student_message`):** Notifikasi ke konselor penanggung jawab (atau piket jika belum ditugaskan) bahwa ada pesan baru pada kasus `RNK-...`.
4. **Jadwal Konseling (`counseling_scheduled`):** Pengingat/pemberitahuan jadwal sesi konseling ke siswa (jika memiliki nomor terverifikasi dan consent) dan konselor terkait.
5. **Tindak Lanjut Wajib (`follow_up_due`):** Pengingat ke konselor saat tenggat tindak lanjut kasus atau SLA terlampaui.

### 5.2 Aturan Redaksi Ketat & Reliabilitas
- **Dilarang keras** mengirim nama pelapor, nama korban, nama terduga pelaku, kelas spesifik korban, isi kronologi, isi pesan chat, maupun tautan/preview file bukti melalui WhatsApp.
- Kegagalan pengiriman WhatsApp (timeout, kuota Wablas habis, gangguan jaringan) **tidak boleh** menggagalkan penyimpanan laporan, pesan chat, atau sesi konseling.

---

## 6. Kebutuhan Non-Fungsional (Non-Functional Requirements)

| Aspek | Target / Standar |
| :--- | :--- |
| **Keamanan & Privasi** | Kepatuhan prinsip UU PDP; RLS aktif pada seluruh 22 tabel; enkripsi AES-256-GCM untuk kolom sensitif; zero-trust API; zero secret leakage ke browser. |
| **Performa** | LCP < 1.5 detik pada koneksi 4G mobile; API p95 < 300 ms; paginasi kursor/offset wajib untuk seluruh daftar kasus & log. |
| **Aksesibilitas & Responsivitas** | Kepatuhan WCAG 2.1 Level AA; mobile-first mulai lebar viewport 360px; navigasi keyboard penuh & kontras warna minimum 4.5:1. |
| **Reliabilitas & Backup** | Outbox transaksional dengan retry exponential backoff (maks 5 kali); backup harian otomatis Supabase + Point-in-Time Recovery (PITR). |
| **Auditabilitas** | Seluruh mutasi otorisasi, akses bukti, perubahan status kasus, dan konfigurasi tercatat di `audit_logs` yang bersifat *append-only*. |

---

## 7. Metrik Keberhasilan (Success Metrics)

- **100%** alur pelaporan anonim berjalan tanpa login dan tanpa keterkaitan ke `profiles`/`students`.
- **0** kebocoran akses lintas-role dalam pengujian RLS (khususnya Admin = 0 akses data kasus/konseling, Management = 0 akses baris individual).
- **100%** kegagalan simulasi Wablas tetap menghasilkan penyimpanan laporan `201 Created` dan entri `notification_outbox` berstatus `failed`/`pending`.
- Waktu rata-rata pelapor menyelesaikan laporan anonim **< 3 menit** di perangkat mobile.

---

## 8. Batasan Ruang Lingkup v1 (Out of Scope)

- Integrasi SSO Dapodik / Google Workspace for Education (disiapkan untuk fase lanjutan; v1 menggunakan Supabase Auth email/NISN-NIP + manajemen akun Admin).
- Aplikasi mobile native (iOS/Android); v1 menggunakan web responsif mobile-first (PWA-ready).
- Panggilan video/suara konseling bawaan (*in-app WebRTC*); sesi daring menggunakan tautan meeting terotorisasi yang disimpan pada `counseling_sessions`.
