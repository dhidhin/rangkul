# UI/UX Guidelines & Design System — Rangkul

**Tagline:** *Berani Bercerita, Aman Terlindungi*  
**Pendekatan Desain:** *Trauma-Informed*, Tenang, Profesional, Ramah Remaja, Mobile-First.

---

## 1. Prinsip Desain Inti

1. **Tidak Mengintimidasi Siswa:** Hindari desain bernuansa hukum/kriminal yang kaku (hindari dominasi hitam pekat, merah mencolok di halaman awal, atau bahasa interogatif). Gunakan sapaan hangat, langkah bertahap (*progressive disclosure*), dan kalimat meyakinkan (*"Kamu tidak sendirian. Ceritakan sesuai kenyamananmu."*).
2. **Privasi Visual (*Shoulder-Surfing Protection*):**
   - Sediakan tombol **Keluar Cepat (Quick Exit)** yang selalu mudah dijangkau pada portal publik dan siswa untuk berpindah seketika ke halaman netral (`window.location.replace`).
   - Pada tampilan pelapor anonim, **jangan** menampilkan nomor laporan secara raksasa di layar utama setelah sesi terbuka; tampilkan tersembunyi/terlipat dengan tombol toggle bila diperlukan.
3. **Pencegahan Kesalahan Fatal Guru BK:**
   - Pada workspace kasus, pisahkan secara visual dengan warna latar, ikon, dan label tegas antara:
     - **Chat dengan Siswa** (terlihat oleh siswa/pelapor),
     - **Catatan Penanganan Internal** (hanya untuk tim BK, badge gembok & latar kuning/biru lembut),
     - **Catatan Konseling Privat** (terkunci khusus konselor pemilik sesi).
4. **Mobile-First (360px+):** Siswa paling sering melapor dari ponsel secara diam-diam. Seluruh alur pelaporan, pelacakan, dan chat harus nyaman dengan satu tangan (target sentuh minimum `44x44px`).

---

## 2. Sistem Warna & Token Desain

| Token | Hex | Penggunaan Utama |
| :--- | :--- | :--- |
| `--color-navy` | `#142B4A` | Teks utama/heading, sidebar navigasi staf, header berwibawa namun tenang. |
| `--color-blue` | `#2563EB` | Aksi primer (CTA utama), tautan aktif, indikator progres wizard. |
| `--color-light-blue` | `#EAF2FF` | Latar sorotan ramah siswa, kartu informasi perlindungan, badge netral aktif. |
| `--color-white` | `#FFFFFF` | Latar permukaan kartu utama, ruang napas (*whitespace*) lega. |
| `--color-success` | `#16A36A` | Status `resolved`, scan `clean`, konfirmasi pengiriman aman, tren positif. |
| `--color-warning` | `#D97706` | Urgensi `high`, status `follow_up`, peringatan wajib simpan token/recovery code. |
| `--color-critical` | `#DC2626` | Urgensi `critical`, banner bahaya darurat, status `infected` / error kritis (hanya dipakai saat benar-benar mendesak). |
| `--color-surface` | `#F8FAFC` | Latar belakang halaman utama agar kontras lembut dengan kartu `#FFFFFF`. |
| `--color-border` | `#E2E8F0` | Garis pemisah tipis dan border input yang bersih. |

**Standar Kontras:** Seluruh kombinasi teks dan latar wajib memenuhi rasio kontras minimum **4.5:1** (WCAG 2.1 AA).

---

## 3. Tipografi, Ikonografi & Tata Letak

- **Font Keluarga:** `Inter` (dimuat via `next/font/google`) dengan fallback sistem bersih.
- **Skala Tipografi:**
  - Display / Hero Landing: `28px–36px` (`font-bold`, `tracking-tight`, warna `#142B4A`).
  - Page Title: `22px–24px` (`font-semibold`).
  - Section / Card Title: `16px–18px` (`font-semibold`).
  - Body / Kronologi / Chat: `15px–16px` (`leading-relaxed` 1.6 agar nyaman dibaca).
  - Caption / Metadata: `12px–13px`.
- **Ikon:** `Lucide Icons` (`strokeWidth={1.75}` konsisten), selalu disertai label teks atau `aria-label` untuk aksesibilitas.
- **Spacing & Radius:** Basis kelipatan `4px`, kartu menggunakan `rounded-xl` (`12px`) dengan shadow halus, tombol dan input `rounded-lg` (`8px`).

---

## 4. Arsitektur Antarmuka per Role (4 Pengalaman Terpisah)

### 4.1 Portal Siswa & Pelapor Anonim (`/` & `/student/*`)
- **Navigasi:** Header sederhana tanpa menu rumit + tombol **Keluar Cepat** di kanan atas + navigasi bawah (*bottom bar*) pada layar mobile untuk siswa login.
- **Wizard Pengaduan 4 Langkah:**
  1. Pilihan Jalur (Anonim Tanpa Akun vs Teridentifikasi dengan Akun) + Penjelasan jujur batasan anonimitas.
  2. Kategori, Urgensi / Indikator Darurat (*Jika sedang terancam langsung, kartu hotline darurat muncul seketika*).
  3. Kronologi, Tanggal, Lokasi, Pihak Terkait & Unggah Bukti (maks 5 file, pratinjau aman).
  4. Persetujuan Privasi & Konfirmasi Pengiriman.
- **Layar Kredensial Anonim (Satu Kali):** Menampilkan `Nomor Laporan`, `Token Akses`, dan `Kode Pemulihan` dengan tombol salin/unduh TXT lokal + **kotak centang konfirmasi wajib** (*"Saya sudah menyimpan nomor laporan, token, dan kode pemulihan di tempat aman"*) sebelum tombol selesai aktif.

### 4.2 Workspace Guru BK (`/counselor/*`)
- **Tata Letak Desktop-Optimized (tetap responsif di tablet/mobile):** Sidebar kiri berwarna `#142B4A`, daftar antrean kasus dengan badge urgensi berwarna jelas (`critical` berdenyut halus non-agresif + banner atas bila ada kasus kritis belum tertangani).
- **Halaman Detail Kasus (2 Kolom pada Desktop):**
  - **Kolom Kiri:** Info ringkas (badge Anonim/Teridentifikasi, status, urgensi, penugasan), kronologi, pihak terlibat, bukti dengan status pemindaian malware & tombol lihat aman (60s signed URL).
  - **Kolom Kanan (Tab Terpisah Tegas):**
    - Tab 1: **Chat Pelapor** (indikator jelas: *"Pesan di sini dapat dibaca oleh pelapor"*).
    - Tab 2: **Catatan Internal BK** (banner: *"Hanya untuk tim Guru BK — tidak terlihat siswa"*).
    - Tab 3: **Riwayat & Konseling** (timeline status + tautan sesi & rekam konseling privat).

### 4.3 Konsol Admin (`/admin/*`)
- Fokus operasional data master: tabel bersih dengan pencarian, paginasi, form modal/drawer shadcn/ui untuk Siswa, Guru, Kelas, Kategori, Manajemen Akun, Konfigurasi Wablas (hanya parameter aman + tombol Test Koneksi), serta tabel Audit Log & Notification Logs read-only.
- Menampilkan informasi eksplisit di sidebar/header bahwa Admin tidak memiliki akses ke isi pengaduan demi menjaga privasi siswa.

### 4.4 Dashboard Manajemen (`/management/*`)
- Tampilan eksekutif bersih: 4 KPI card di atas (Total Laporan, Tingkat Penyelesaian, Rata-rata Respons Pertama, Kepatuhan SLA Kritis), diikuti grafik kategori, grafik per kelas (dengan label info *"Kelas dengan < 3 laporan digabungkan ke 'Lainnya' demi privasi siswa"*), grafik tren waktu, serta tombol **Export CSV / PDF Agregat**.

---

## 5. Standar State & Komponen Wajib

Setiap halaman dan komponen data wajib mengimplementasikan 5 state standar:
1. **Loading State:** Komponen `Skeleton` yang menyerupai bentuk kartu/tabel asli (bukan sekadar spinner polos).
2. **Empty State:** Ilustrasi ikon Lucide lembut, judul suportif, penjelasan singkat, dan CTA bila relevan.
3. **Error State:** Pesan kesalahan ramah tanpa stack trace, menampilkan `requestId` kecil untuk pelaporan teknis + tombol **Coba Lagi**.
4. **Confirmation Dialog (`AlertDialog`):** Wajib untuk aksi berdampak tinggi (mengubah status ke `rejected`/`closed`, mencabut token anonim, menonaktifkan akun, menghapus master data).
5. **Accessibility:** Fokus ring terlihat (`focus-visible:ring-2 ring-blue-600`), urutan tab logis, `aria-live="polite"` untuk pembaruan pesan chat dan notifikasi toast.
