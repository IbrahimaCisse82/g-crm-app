import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PdfPreview } from '@/components/PdfPreview';
import type { PdfData } from '@/utils/generatePdf';

/**
 * Numéro de document cliquable : un simple toucher ouvre le document.
 * Zone tactile d'au moins 32 px de haut, soulignement au survol, lisible au clavier.
 */
export function DocNumber({ numero, onOpen, className = '' }: { numero: string | null | undefined; onOpen: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
      title={`Voir ${numero ?? 'le document'}`}
      className={`-my-1.5 py-1.5 min-h-8 text-left font-bold text-primary underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none rounded-sm ${className}`}
    >
      {numero || '—'}
    </button>
  );
}

/** Fenêtre de consultation d'un document (aperçu A4, zoom, impression, téléchargement). */
export function DocumentViewer({ data, onClose, actions }: { data: PdfData | null; onClose: () => void; actions?: ReactNode }) {
  const label = data ? ({ facture: 'Facture', devis: 'Devis', avoir: 'Avoir', recu: 'Reçu' } as const)[data.type] : '';
  return (
    <Dialog open={!!data} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-[860px] max-h-[94dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{label} {data?.numero}</DialogTitle>
        </DialogHeader>
        {data && <PdfPreview data={data} />}
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </DialogContent>
    </Dialog>
  );
}
