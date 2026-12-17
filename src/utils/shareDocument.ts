import { toast } from 'sonner';
import { generatePdfBlob, generatePdfBlobServer, pdfFileName, assertPdfExportAllowed, type PdfData } from './generatePdf';

interface ShareDocData {
  type: 'facture' | 'devis';
  numero: string;
  client: string;
  montant_ttc: number;
  devise?: string;
  date: string;
  pdfData?: PdfData;
}

const fmtMoney = (n: number, devise = 'FCFA') =>
  new Intl.NumberFormat('fr-FR').format(Math.round(n || 0)).replace(/\u202F/g, '\u00A0') + '\u00A0' + devise;

export async function shareDocument(data: ShareDocData) {
  const label = data.type === 'facture' ? 'Facture' : 'Devis';
  const title = `${label} ${data.numero}`;
  const text = `${label} ${data.numero}\nClient : ${data.client}\nMontant TTC : ${fmtMoney(data.montant_ttc, data.devise)}\nDate : ${data.date}`;

  // Generate PDF file attachment if pdfData provided
  let files: File[] | undefined;
  if (data.pdfData) {
    try {
      await assertPdfExportAllowed();
      let pdfBlob: Blob;
      try {
        pdfBlob = await generatePdfBlob(data.pdfData);
      } catch {
        // Rendu navigateur en échec ou > 8 s : on bascule sur le serveur
        pdfBlob = await generatePdfBlobServer(data.pdfData);
      }
      files = [new File([pdfBlob], pdfFileName(data.pdfData), { type: 'application/pdf' })];
    } catch {
      // Si aucune génération n'aboutit, on partage le texte seul
      console.warn('PDF generation failed, sharing text only');
    }
  }

  const canShare = typeof navigator.share === 'function';
  const isInIframe = window.self !== window.top;

  if (canShare && !isInIframe) {
    const canShareFiles = files && navigator.canShare?.({ files });

    try {
      await navigator.share({
        title,
        text,
        ...(canShareFiles ? { files } : {}),
      });
    } catch (e: unknown) {
      if (e instanceof Error && e.name !== 'AbortError') {
        await copyToClipboard(text);
      }
    }
  } else {
    await copyToClipboard(text);
  }
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Contenu copié dans le presse-papiers');
  } catch {
    toast.error('Partage non supporté sur ce navigateur');
  }
}
