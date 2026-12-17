-- Signature électronique de l'émetteur, imprimée sur les factures.
-- Stockée dans un espace PRIVÉ (contrairement au logo) : une signature publique pourrait être copiée.
ALTER TABLE public.entreprises ADD COLUMN IF NOT EXISTS signature_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('signatures', 'signatures', false, 1048576, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "signatures_select_own" ON storage.objects;
DROP POLICY IF EXISTS "signatures_insert_own" ON storage.objects;
DROP POLICY IF EXISTS "signatures_update_own" ON storage.objects;
DROP POLICY IF EXISTS "signatures_delete_own" ON storage.objects;
CREATE POLICY "signatures_select_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'signatures' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "signatures_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'signatures' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "signatures_update_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'signatures' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "signatures_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'signatures' AND (storage.foldername(name))[1] = auth.uid()::text);
