import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { PenLine } from 'lucide-react';
import { useSignature } from '@/hooks/useSignature';
import { errorMessage } from '@/lib/errors';

/** Signature électronique de l'émetteur : imprimée en bas des factures, au-dessus de « Signature & cachet ». */
export default function SignatureField() {
  const sig = useSignature();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File) => {
    setBusy(true);
    try {
      await sig.upload(file);
      toast.success('Signature enregistrée : elle apparaît sur vos factures');
    } catch (e: unknown) {
      toast.error(errorMessage(e, "Impossible d'enregistrer la signature"));
    }
    setBusy(false);
  };

  const onRemove = async () => {
    setBusy(true);
    try {
      await sig.remove();
      toast.success('Signature retirée');
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Impossible de retirer la signature'));
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Signature électronique</label>
      <div className="flex flex-wrap items-center gap-3">
        {sig.dataUrl ? (
          <img src={sig.dataUrl} alt="Signature enregistrée" className="h-16 w-40 object-contain rounded-lg border border-border bg-white p-1" />
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            aria-label="Ajouter une signature"
            className="h-16 w-40 rounded-lg border-2 border-dashed border-border flex items-center justify-center gap-2 text-xs text-muted-foreground hover:border-primary hover:bg-primary/5 transition-colors"
          >
            <PenLine className="h-4 w-4" /> {sig.isLoading ? 'Chargement…' : 'Aucune'}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ''; }}
        />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="text-xs text-primary font-semibold hover:underline disabled:opacity-50">
          {busy ? 'Envoi en cours…' : sig.hasSignature ? 'Changer' : 'Ajouter une signature'}
        </button>
        {sig.hasSignature && !busy && (
          <button type="button" onClick={onRemove} className="text-xs text-destructive font-semibold hover:underline">Retirer</button>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">PNG à fond transparent conseillé, 1 Mo maximum. Image privée : seule votre session peut la lire.</p>
    </div>
  );
}
