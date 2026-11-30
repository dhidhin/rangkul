-- ============================================================================
-- Rangkul (Student SafeCare) — Seed Data (Non-PII Categories & Default Settings)
-- ============================================================================

INSERT INTO public.categories (slug, name, description, default_urgency, display_order, is_active)
VALUES
  (
    'perundungan-verbal',
    'Perundungan Verbal & Penghinaan',
    'Ejekan berulang, hinaan, ancaman kata-kata, atau intimidasi lisan di lingkungan sekolah.',
    'medium',
    1,
    true
  ),
  (
    'perundungan-sosial',
    'Pengucilan & Perundungan Sosial',
    'Pengucilan sengaja dari kelompok, penyebaran rumor, atau mempermalukan di depan umum.',
    'medium',
    2,
    true
  ),
  (
    'kekerasan-fisik',
    'Kekerasan Fisik',
    'Pemukulan, dorongan keras, perkelahian sepihak, perusakan barang pribadi, atau penganiayaan fisik.',
    'high',
    3,
    true
  ),
  (
    'perundungan-siber',
    'Perundungan Siber (Cyberbullying)',
    'Pelecehan, penyebaran foto/video tanpa izin, doxing, atau ancaman melalui media sosial dan grup chat.',
    'high',
    4,
    true
  ),
  (
    'kekerasan-seksual',
    'Kekerasan atau Pelecehan Seksual',
    'Sentuhan tidak pantas, pelecehan verbal/visual bernuansa seksual, pemaksaan, atau eksploitasi.',
    'critical',
    5,
    true
  ),
  (
    'ancaman-keselamatan-diri',
    'Krisis Keselamatan Diri / Darurat',
    'Kondisi terancam bahaya langsung, tekanan psikologis berat, atau dorongan melukai diri sendiri.',
    'critical',
    6,
    true
  ),
  (
    'konseling-pribadi',
    'Permintaan Pendampingan & Konseling',
    'Permohonan bimbingan pribadi, kecemasan akademik, konflik teman sebaya, atau dukungan emosional.',
    'low',
    7,
    true
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.system_settings (key, value, description, is_sensitive)
VALUES
  (
    'anonymous_token_expiry_days',
    '90'::jsonb,
    'Masa berlaku default token pelacakan laporan anonim dalam hari.',
    false
  ),
  (
    'max_attachments_per_report',
    '5'::jsonb,
    'Jumlah maksimal file bukti yang dapat diunggah per laporan.',
    false
  ),
  (
    'max_attachment_size_mb',
    '10'::jsonb,
    'Ukuran maksimal per file bukti dalam megabyte.',
    false
  ),
  (
    'wablas_notifications_enabled',
    'true'::jsonb,
    'Mengaktifkan atau menonaktifkan pengiriman notifikasi WhatsApp melalui outbox Wablas.',
    false
  ),
  (
    'critical_sla_minutes',
    '15'::jsonb,
    'Target waktu respons awal Guru BK untuk laporan urgensi kritis (menit).',
    false
  ),
  (
    'emergency_hotlines',
    '{"sapa129":"129","polisi":"110","school_bk_label":"Guru BK Piket Sekolah"}'::jsonb,
    'Daftar kontak darurat publik yang ditampilkan pada formulir laporan.',
    false
  )
ON CONFLICT (key) DO NOTHING;
