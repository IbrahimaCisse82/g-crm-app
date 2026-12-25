import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { formatDate } from '@/lib/formatDate';
import { toast } from 'sonner';
import { resolveCountry, penalitesPourPays, montantEnLettres } from '@/lib/fiscal';
import { enregistrerFichier, isNativeApp, partagerFichierNatif } from '@/lib/native';

interface PdfArticle {
  nom: string;
  quantite: number;
  prix_unitaire: number;
  /** Taux TVA spécifique à la ligne (en %). Si non défini, on utilise data.tva_pct */
  tva_pct?: number;
}

interface PdfClient {
  nom?: string | null;
  ninea?: string | null;
  adresse?: string | null;
  telephone?: string | null;
  email?: string | null;
}

interface PdfData {
  /** Régime TVA figé sur le document à sa création (prioritaire sur le réglage actuel de l'entreprise) */
  avec_tva?: boolean | null;
  type: 'facture' | 'devis' | 'recu' | 'avoir';
  numero: string;
  date: string;
  echeance?: string | null;
  date_livraison?: string | null;
  validite_jours?: number;
  client: string;
  clientDetails?: PdfClient | null;
  articles: PdfArticle[];
  montant_ht: number;
  montant_tva: number;
  montant_ttc: number;
  tva_pct: number;
  /** Pourcentage de retenue à la source (BRS 5% au Sénégal). 0 si non applicable. */
  retenue_source_pct?: number;
  montant_retenue?: number;
  net_a_payer?: number;
  mode_paiement?: string | null;
  notes?: string | null;
  conditions_paiement?: string | null;
  penalites_retard?: string | null;
  // Recu-specific
  reference?: string | null;
  description?: string | null;
  facture_ref?: string | null;
  // Avoir-specific
  motif?: string | null;
  entreprise?: {
    nom?: string;
    adresse?: string | null;
    telephone?: string | null;
    email?: string | null;
    ninea?: string | null;
    rccm?: string | null;
    regime_fiscal?: string | null;
    assujetti_tva?: boolean | null;
    devise?: string;
    logo_url?: string | null;
    pays?: string | null;
    /** Signature électronique, déjà chargée en data URL (image privée) */
    signature_data_url?: string | null;
  } | null;
}

function esc(str: string | number | null | undefined): string {
  if (str === null || str === undefined || str === '') return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const fmt = (n: number, devise = 'FCFA') =>
  // Espace insécable classique : l'espace fine (U+202F) d'Intl disparaît dans certaines polices du PDF (541750).
  new Intl.NumberFormat('fr-FR').format(Math.round(n || 0)).replace(/[\u202F\u00A0\s]/g, '\u00A0') + '\u00A0' + esc(devise);

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const fmtDate = (d: string | null | undefined) => {
  if (!d) return '';
  try { return formatDate(d); } catch { return esc(d); }
};

export type { PdfData };

export function generatePdfHtml(data: PdfData): string {
  const devise = data.entreprise?.devise || 'FCFA';
  const titleMap = { facture: 'FACTURE', devis: 'DEVIS', recu: 'REÇU', avoir: 'AVOIR' } as const;
  const title = titleMap[data.type];
  const articles = Array.isArray(data.articles) ? data.articles as PdfArticle[] : [];
  const companyName = esc(data.entreprise?.nom) || 'Mon Entreprise';
  const defaultTva = data.tva_pct ?? 0;
  // Entreprise non assujettie : document sans aucune colonne ni ligne de TVA (sauf ancien document qui en comporte)
  const sansTva = !(Number(data.montant_tva) > 0) && (typeof data.avec_tva === 'boolean'
    ? !data.avec_tva
    : (data.entreprise?.assujetti_tva === false || data.entreprise?.regime_fiscal === 'Exonéré'));

  // Récap TVA par taux (regroupe les lignes par taux)
  const tvaGroups = new Map<number, { base: number; tva: number }>();
  articles.forEach(a => {
    const rate = a.tva_pct ?? defaultTva;
    const base = (a.quantite || 0) * (a.prix_unitaire || 0);
    const t = base * rate / 100;
    const cur = tvaGroups.get(rate) || { base: 0, tva: 0 };
    cur.base += base;
    cur.tva += t;
    tvaGroups.set(rate, cur);
  });
  const sortedRates = Array.from(tvaGroups.keys()).sort((a, b) => a - b);

  const retenuePct = data.retenue_source_pct ?? 0;
  const retenueAmount = data.montant_retenue ?? (retenuePct > 0 ? Math.round(data.montant_ht * retenuePct / 100) : 0);
  const netAPayer = data.net_a_payer ?? (data.montant_ttc - retenueAmount);
  const country = resolveCountry(data.entreprise);
  const idLabel = country.idFiscal;
  // Le texte par défaut commence déjà par « Pénalités de retard : » : on ne répète pas l'intitulé
  const penalites = penalitesPourPays(data.penalites_retard, country)?.replace(/^\s*pénalités de retard\s*:\s*/i, '');
  const montantFinal = retenuePct > 0 ? netAPayer : data.montant_ttc;
  const arreteLabel = { facture: 'Arrêtée la présente facture', devis: 'Arrêté le présent devis', recu: 'Arrêté le présent reçu', avoir: 'Arrêté le présent avoir' }[data.type];

  // Footer info parts
  const footerParts: string[] = [companyName];
  if (data.entreprise?.adresse) footerParts.push(esc(data.entreprise.adresse));
  if (data.entreprise?.telephone) footerParts.push('Tél: ' + esc(data.entreprise.telephone));
  if (data.entreprise?.email) footerParts.push(esc(data.entreprise.email));
  if (data.entreprise?.ninea) footerParts.push(idLabel + ': ' + esc(data.entreprise.ninea));
  if (data.entreprise?.rccm) footerParts.push('RCCM: ' + esc(data.entreprise.rccm));

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8"/>
<title>${esc(title)} ${esc(data.numero)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { height: 100%; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: #1a1a2e; padding: 40px; font-size: 12px; display: flex; flex-direction: column; min-height: 100vh; width: 794px; }
  .header { display: flex; justify-content: space-between; margin-bottom: 28px; }
  .company { max-width: 55%; display: flex; align-items: flex-start; gap: 12px; }
  .company-logo { height: 50px; width: 50px; object-fit: contain; border-radius: 4px; }
  .company h1 { font-size: 20px; color: #10b981; margin-bottom: 4px; }
  .company p { color: #555; font-size: 11px; line-height: 1.55; }
  .doc-info { text-align: right; }
  .doc-info h2 { font-size: 26px; font-weight: 900; color: #1a1a2e; letter-spacing: 2px; }
  .doc-info .num { font-size: 13px; color: #10b981; font-weight: 700; margin: 4px 0; }
  .doc-info p { color: #555; font-size: 11px; }
  .client-box { background: #f8f9fa; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin-bottom: 22px; max-width: 340px; }
  .client-box .label { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: #999; font-weight: 700; margin-bottom: 4px; }
  .client-box .name { font-size: 14px; font-weight: 700; margin-bottom: 4px; }
  .client-box p { color: #555; font-size: 10.5px; line-height: 1.5; }
  table.lines { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
  table.lines thead th { background: #1a1a2e; color: white; padding: 9px 10px; text-align: left; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.5px; }
  table.lines thead th:first-child { border-radius: 6px 0 0 0; }
  table.lines thead th:last-child { border-radius: 0 6px 0 0; text-align: right; }
  table.lines thead th.right { text-align: right; }
  table.lines tbody td { padding: 9px 10px; border-bottom: 1px solid #eee; font-size: 11.5px; }
  table.lines tbody td.right { text-align: right; }
  .totals { display: flex; justify-content: flex-end; gap: 18px; flex-wrap: wrap; }
  .amount-words { margin: 14px 0 4px; font-size: 11px; color: #333; font-style: italic; }
  .amount-words strong { font-style: normal; }
  .tva-recap { min-width: 220px; border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px 10px; }
  .tva-recap .label { font-size: 9px; text-transform: uppercase; color: #999; font-weight: 700; margin-bottom: 4px; letter-spacing: 0.5px; }
  .tva-recap-row { display: flex; justify-content: space-between; font-size: 10.5px; padding: 2px 0; color: #444; }
  .totals-box { width: 290px; }
  .totals-row { display: flex; justify-content: space-between; padding: 5px 0; font-size: 12px; }
  .totals-row.total { border-top: 2px solid #1a1a2e; padding-top: 9px; margin-top: 4px; font-size: 15px; font-weight: 900; }
  .totals-row.net { border-top: 2px solid #10b981; padding-top: 9px; margin-top: 4px; font-size: 15px; font-weight: 900; color: #10b981; }
  .totals-row.retenue { color: #d97706; font-size: 11px; }
  .legal { margin-top: 22px; padding: 12px; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 6px; font-size: 10px; color: #7c2d12; line-height: 1.6; }
  .legal strong { color: #431407; }
  .notes { margin-top: 14px; padding: 10px 12px; background: #f8f9fa; border-radius: 6px; font-size: 11px; color: #555; line-height: 1.5; }
  .notes strong { color: #333; }
  /* Zone de signature juste sous le contenu (totaux et mentions), à droite ; le pied de page reste en bas */
  .signature { margin-top: 28px; display: flex; justify-content: flex-end; break-inside: avoid; page-break-inside: avoid; }
  .signature-box { width: 240px; text-align: center; font-size: 10px; color: #777; }
  .signature-img { display: block; height: 80px; max-width: 220px; margin: 0 auto 4px; object-fit: contain; }
  .signature-space { height: 80px; }
  .signature-line { border-top: 1px solid #999; padding-top: 6px; }
  .signature + .footer { margin-top: auto; padding-top: 10px; }
  .footer { margin-top: auto; text-align: center; color: #888; font-size: 9px; border-top: 1px solid #ddd; padding-top: 10px; line-height: 1.6; }
  .content { flex: 0 0 auto; }
  @media print {
    body { padding: 20px; min-height: 100vh; }
    @page { margin: 10mm; }
  }
</style>
</head>
<body>
  <div class="content">
  <div class="header">
    <div class="company">
      ${data.entreprise?.logo_url ? `<img class="company-logo" src="${esc(data.entreprise.logo_url)}" alt="Logo" crossorigin="anonymous"/>` : ''}
      <div>
      <h1>${companyName}</h1>
      ${data.entreprise?.adresse ? `<p>${esc(data.entreprise.adresse)}</p>` : ''}
      ${data.entreprise?.telephone ? `<p>Tél: ${esc(data.entreprise.telephone)}</p>` : ''}
      ${data.entreprise?.email ? `<p>${esc(data.entreprise.email)}</p>` : ''}
      ${data.entreprise?.ninea ? `<p><strong>${idLabel} :</strong> ${esc(data.entreprise.ninea)}</p>` : ''}
      ${data.entreprise?.rccm ? `<p><strong>RCCM :</strong> ${esc(data.entreprise.rccm)}</p>` : ''}
      </div>
    </div>
    <div class="doc-info">
      <h2>${esc(title)}</h2>
      <p class="num">${esc(data.numero)}</p>
      <p>Date d'émission : ${esc(fmtDate(data.date))}</p>
      ${data.type === 'facture' && data.date_livraison ? `<p>Date de livraison : ${esc(fmtDate(data.date_livraison))}</p>` : ''}
      ${data.type === 'facture' && data.echeance ? `<p>Échéance : ${esc(fmtDate(data.echeance))}</p>` : ''}
      ${data.type === 'devis' && data.validite_jours ? `<p>Validité : ${data.validite_jours} jours</p>` : ''}
      ${(data.type === 'facture' || data.type === 'recu') && data.mode_paiement ? `<p>Paiement : ${esc(data.mode_paiement)}</p>` : ''}
      ${data.type === 'recu' && data.reference ? `<p>Réf : ${esc(data.reference)}</p>` : ''}
      ${data.type === 'avoir' && data.facture_ref ? `<p>Facture : ${esc(data.facture_ref)}</p>` : ''}
    </div>
  </div>

  <div class="client-box">
    <div class="label">Client</div>
    <div class="name">${esc(data.clientDetails?.nom || data.client)}</div>
    ${data.clientDetails?.adresse ? `<p>${esc(data.clientDetails.adresse)}</p>` : ''}
    ${data.clientDetails?.telephone ? `<p>Tél: ${esc(data.clientDetails.telephone)}</p>` : ''}
    ${data.clientDetails?.email ? `<p>${esc(data.clientDetails.email)}</p>` : ''}
    ${data.clientDetails?.ninea ? `<p><strong>${idLabel} :</strong> ${esc(data.clientDetails.ninea)}</p>` : ''}
  </div>

  ${data.type === 'recu' ? `
  <div style="background: #ecfdf5; border: 1px solid #10b981; border-radius: 8px; padding: 20px; margin-bottom: 20px; text-align: center;">
    <div style="font-size: 11px; text-transform: uppercase; color: #059669; font-weight: 700; letter-spacing: 1px; margin-bottom: 6px;">Montant encaissé</div>
    <div style="font-size: 28px; font-weight: 900; color: #059669;">${fmt(data.montant_ttc, devise)}</div>
  </div>
  ${data.description ? `<div class="notes"><strong>Description :</strong> ${esc(data.description)}</div>` : ''}
  ${data.facture_ref ? `<div class="notes" style="margin-top:8px;"><strong>Facture associée :</strong> ${esc(data.facture_ref)}</div>` : ''}
  ` : `
  <table class="lines">
    <thead>
      <tr>
        <th>Désignation</th>
        <th class="right">Qté</th>
        <th class="right">${sansTva ? 'Prix unitaire' : 'PU HT'}</th>
        ${sansTva ? '' : '<th class="right">TVA</th>'}
        <th class="right">${sansTva ? 'Montant' : 'Total HT'}</th>
      </tr>
    </thead>
    <tbody>
      ${articles.map(a => {
        const rate = a.tva_pct ?? defaultTva;
        return `<tr>
          <td>${esc(a.nom)}</td>
          <td class="right">${a.quantite}</td>
          <td class="right">${fmt(a.prix_unitaire, devise)}</td>
          ${sansTva ? '' : `<td class="right">${rate}%</td>`}
          <td class="right">${fmt(a.quantite * a.prix_unitaire, devise)}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>

  <div class="totals">
    ${!sansTva && (sortedRates.length > 1 || (sortedRates.length === 1 && sortedRates[0] > 0)) ? `
    <div class="tva-recap">
      <div class="label">Récapitulatif TVA</div>
      ${sortedRates.map(rate => {
        const g = tvaGroups.get(rate)!;
        return `<div class="tva-recap-row"><span>Base ${rate}%</span><span>${fmt(g.base, devise)}</span></div>
                <div class="tva-recap-row"><span>TVA ${rate}%</span><span>${fmt(g.tva, devise)}</span></div>`;
      }).join('')}
    </div>` : ''}
    <div class="totals-box">
      ${sansTva ? '' : `<div class="totals-row"><span>Total HT</span><span>${fmt(data.montant_ht, devise)}</span></div>
      <div class="totals-row"><span>Total TVA</span><span>${fmt(data.montant_tva, devise)}</span></div>`}
      <div class="totals-row total"><span>${data.type === 'avoir' ? (sansTva ? 'Total avoir' : 'Total avoir TTC') : (sansTva ? 'Total' : 'Total TTC')}</span><span>${fmt(data.montant_ttc, devise)}</span></div>
      ${retenuePct > 0 ? `
        <div class="totals-row retenue"><span>Retenue à la source (${retenuePct}%)</span><span>− ${fmt(retenueAmount, devise)}</span></div>
        <div class="totals-row net"><span>Net à payer</span><span>${fmt(netAPayer, devise)}</span></div>
      ` : ''}
    </div>
  </div>
  ${data.type === 'avoir' && data.motif ? `<div class="notes"><strong>Motif :</strong> ${esc(data.motif)}</div>` : ''}
  ${sansTva && data.type !== 'facture' ? `<div class="notes"><strong>TVA non applicable</strong> — entreprise non assujettie à la TVA.</div>` : ''}
  `}

  <div class="amount-words">${arreteLabel} à la somme de : <strong>${esc(capitalize(montantEnLettres(montantFinal, devise)))}</strong>${retenuePct > 0 && data.type === 'facture' ? ' (net à payer)' : ''}.</div>

  ${data.notes ? `<div class="notes"><strong>Notes :</strong> ${esc(data.notes)}</div>` : ''}

  ${data.type === 'facture' ? `
  <div class="legal">
    ${data.conditions_paiement ? `<div><strong>Conditions de paiement :</strong> ${esc(data.conditions_paiement)}</div>` : ''}
    ${penalites ? `<div style="margin-top:4px;"><strong>Pénalités de retard :</strong> ${esc(penalites)}</div>` : ''}
    ${retenuePct > 0 ? `<div style="margin-top:4px;"><strong>Retenue à la source :</strong> Conformément au ${esc(country.codeImpots)}, une retenue à la source de ${retenuePct}% est appliquée sur le montant HT des prestations de services.</div>` : ''}
    ${sansTva ? `<div style="margin-top:4px;"><strong>TVA non applicable</strong> — entreprise non assujettie à la TVA.</div>` : ''}
  </div>
  ` : ''}
  </div>

  ${data.type === 'facture' ? `
  <div class="signature">
    <div class="signature-box">
      ${data.entreprise?.signature_data_url && /^data:image\/(png|jpeg|webp);base64,/.test(data.entreprise.signature_data_url)
        ? `<img class="signature-img" src="${data.entreprise.signature_data_url}" alt="Signature"/>`
        : '<div class="signature-space"></div>'}
      <div class="signature-line">Signature & cachet de l'émetteur</div>
    </div>
  </div>` : ''}

  <div class="footer">
    ${footerParts.join(' — ')}
  </div>
</body>
</html>`;

  return html;
}

/** Délai au-delà duquel le rendu navigateur est jugé en échec (cahier des charges §3.10). */
export const CLIENT_PDF_TIMEOUT_MS = 8000;

export class PdfTimeoutError extends Error {
  constructor() { super('Génération PDF trop longue'); this.name = 'PdfTimeoutError'; }
}

/** Rejette si la promesse ne se résout pas dans le délai imparti. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new PdfTimeoutError()), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

async function renderClientPdf(data: PdfData, iframe: HTMLIFrameElement): Promise<Blob> {
  const html = generatePdfHtml(data);

  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '0';
  iframe.style.width = '794px';
  iframe.style.height = '1123px';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) throw new Error('Cannot create iframe');

    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    await new Promise(resolve => setTimeout(resolve, 500));

    const canvas = await html2canvas(iframeDoc.body, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      width: 794,
      windowWidth: 794,
      backgroundColor: '#ffffff',
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = 210;
    const pdfHeight = 297;
    const imgWidth = pdfWidth;
    const imgHeight = (canvas.height * pdfWidth) / canvas.width;

    // Le contenu dépasse souvent l'A4 de quelques pixels (marges, arrondis) : on le ramène sur une page
    // plutôt que de créer une page presque vide.
    if (imgHeight <= pdfHeight + 3) {
      const h = Math.min(imgHeight, pdfHeight);
      pdf.addImage(imgData, 'JPEG', 0, 0, imgWidth * (h / imgHeight), h);
    } else {
      let position = 0;
      let remaining = imgHeight;
      while (remaining > 3) {
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        remaining -= pdfHeight;
        position -= pdfHeight;
        if (remaining > 3) pdf.addPage();
      }
    }

    return pdf.output('blob');
  } finally {
    if (iframe.parentNode) document.body.removeChild(iframe);
  }
}

/**
 * Génère un PDF dans le navigateur (html2canvas + jsPDF).
 * Échoue avec PdfTimeoutError au-delà de `timeoutMs` (8 s par défaut).
 */
export async function generatePdfBlob(data: PdfData, timeoutMs = CLIENT_PDF_TIMEOUT_MS): Promise<Blob> {
  const iframe = document.createElement('iframe');
  try {
    return await withTimeout(renderClientPdf(data, iframe), timeoutMs);
  } finally {
    // Retire l'iframe même si le rendu reste bloqué au-delà du délai
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  }
}

/** Génère le PDF côté serveur via l'Edge Function `generate-pdf-server`. */
export async function generatePdfBlobServer(data: PdfData): Promise<Blob> {
  const { supabase } = await import('@/integrations/supabase/client');
  const { data: blob, error } = await supabase.functions.invoke('generate-pdf-server', { body: data });
  if (error) {
    let message = 'Génération serveur impossible';
    try {
      const ctx = (error as { context?: Response }).context;
      const body = ctx ? await ctx.json() : null;
      if (body?.error) message = body.error;
    } catch { /* corps non JSON */ }
    throw new Error(message);
  }
  if (!(blob instanceof Blob)) throw new Error('Réponse serveur invalide');
  return blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
}

export function pdfFileName(data: PdfData) {
  const labelMap = { facture: 'Facture', devis: 'Devis', recu: 'Recu', avoir: 'Avoir' } as const;
  return `${labelMap[data.type]}_${data.numero.replace(/[/\\]/g, '-')}.pdf`;
}

function saveBlob(blob: Blob, filename: string) {
  // Navigateur : téléchargement ; application iPhone : feuille de partage (Fichiers, WhatsApp, Imprimer…)
  void enregistrerFichier(blob, filename);
}

/** Ouvre la version HTML pour impression navigateur (dernier recours). */
export function printPdfHtml(data: PdfData) {
  const blob = new Blob([generatePdfHtml(data)], { type: 'text/html' });
  if (isNativeApp()) {
    // iPhone : pas de fenêtre d'impression, la feuille de partage propose « Imprimer »
    void partagerFichierNatif(blob, pdfFileName(data).replace(/\.pdf$/, '.html'));
    return;
  }
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) win.onload = () => setTimeout(() => win.print(), 300);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export class PdfPlanError extends Error {
  constructor() { super('Export PDF réservé au plan Pro'); this.name = 'PdfPlanError'; }
}

/**
 * Vérifie auprès du serveur que le compte a droit à l'export PDF (plan Pro ou offre en cours).
 * Toute incertitude (hors connexion, erreur) est traitée comme un refus.
 */
export async function assertPdfExportAllowed(): Promise<void> {
  const { supabase } = await import('@/integrations/supabase/client');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) throw new PdfPlanError();
  const { data: plan, error } = await supabase.rpc('get_user_plan', { _user: session.user.id });
  if (error) throw new Error("Impossible de vérifier votre abonnement. Vérifiez votre connexion.");
  if (plan !== 'pro') throw new PdfPlanError();
}

/** Téléchargement via le serveur, avec notifications. */
export async function downloadPdfServer(data: PdfData): Promise<boolean> {
  const id = toast.loading('Génération du PDF côté serveur…');
  try {
    saveBlob(await generatePdfBlobServer(data), pdfFileName(data));
    toast.success('PDF généré côté serveur', { id });
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Génération serveur impossible', {
      id,
      action: { label: 'Imprimer', onClick: () => printPdfHtml(data) },
    });
    return false;
  }
}

/**
 * Télécharge le PDF. Rendu navigateur d'abord ; en cas d'échec ou au-delà de 8 s,
 * propose « Générer côté serveur » (ou l'impression HTML en dernier recours).
 * Retourne 'client' si le PDF a été produit dans le navigateur, sinon 'fallback'.
 */
export async function downloadPdf(data: PdfData): Promise<'client' | 'fallback'> {
  try {
    await assertPdfExportAllowed();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Export PDF indisponible');
    return 'fallback';
  }
  try {
    saveBlob(await generatePdfBlob(data), pdfFileName(data));
    return 'client';
  } catch (e) {
    const timeout = e instanceof PdfTimeoutError;
    toast.error(timeout ? 'La génération du PDF prend trop de temps' : 'La génération du PDF a échoué dans le navigateur', {
      description: 'Vous pouvez le générer côté serveur.',
      duration: 15000,
      action: { label: 'Générer côté serveur', onClick: () => { void downloadPdfServer(data); } },
      cancel: { label: 'Imprimer', onClick: () => printPdfHtml(data) },
    });
    return 'fallback';
  }
}
