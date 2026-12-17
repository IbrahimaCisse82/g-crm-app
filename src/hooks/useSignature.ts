import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useApp } from '@/context/AppContext';

const MAX_BYTES = 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

/**
 * Signature électronique de l'émetteur (espace de stockage privé).
 * L'image est chargée en data URL pour être intégrée telle quelle au PDF.
 */
export function useSignature() {
  const { user } = useAuth();
  const { entreprise } = useApp();
  const qc = useQueryClient();
  const path = (entreprise.data as { signature_path?: string | null } | undefined)?.signature_path || null;
  const key = ['signature', path];

  const query = useQuery({
    queryKey: key,
    enabled: !!path,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('signatures').download(path!);
      if (error) throw error;
      return blobToDataUrl(data);
    },
  });

  const upload = async (file: File) => {
    if (!user) throw new Error('Non connecté');
    if (!TYPES.includes(file.type)) throw new Error('Format accepté : PNG (fond transparent conseillé), JPG ou WebP');
    if (file.size > MAX_BYTES) throw new Error('La signature ne doit pas dépasser 1 Mo');
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const newPath = `${user.id}/signature-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('signatures').upload(newPath, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    await entreprise.upsert({ signature_path: newPath });
    if (path) await supabase.storage.from('signatures').remove([path]);
    qc.invalidateQueries({ queryKey: ['signature'] });
  };

  const remove = async () => {
    await entreprise.upsert({ signature_path: null });
    if (path) await supabase.storage.from('signatures').remove([path]);
    qc.invalidateQueries({ queryKey: ['signature'] });
  };

  return { dataUrl: path ? query.data ?? null : null, isLoading: !!path && query.isLoading, hasSignature: !!path, upload, remove };
}
