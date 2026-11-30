-- ============================================================================
-- Rangkul (Student SafeCare) — Migration 0005: Private Evidence Storage Bucket
-- All reads/writes are mediated server-side; fail-closed 60s signed URLs only.
-- ============================================================================

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'report-evidence',
  'report-evidence',
  false,
  10485760,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'audio/mpeg',
    'audio/mp4',
    'audio/wav'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Ensure no direct client storage policies exist for 'report-evidence'
DROP POLICY IF EXISTS "report_evidence_no_direct_client_access" ON storage.objects;
