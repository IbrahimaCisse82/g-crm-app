// Rendu PDF A4 côté serveur (fallback quand html2canvas échoue ou dépasse 8 s côté navigateur).
// Mise en page vectorielle avec pdf-lib : légère, sans navigateur headless.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type PDFImage } from "npm:pdf-lib@1.17.1";
import { resolveCountry, penalitesPourPays, montantEnLettres } from "../_shared/fiscal.ts";

export interface PdfArticle { nom: string; quantite: number; prix_unitaire: number; tva_pct?: number }
export interface PdfData {
  type: "facture" | "devis" | "recu" | "avoir";
  numero: string;
  date: string;
  echeance?: string | null;
  date_livraison?: string | null;
  validite_jours?: number;
  client: string;
  clientDetails?: { nom?: string | null; ninea?: string | null; adresse?: string | null; telephone?: string | null; email?: string | null } | null;
  articles: PdfArticle[];
  montant_ht: number;
  montant_tva: number;
  montant_ttc: number;
  tva_pct: number;
  retenue_source_pct?: number;
  montant_retenue?: number;
  net_a_payer?: number;
  mode_paiement?: string | null;
  notes?: string | null;
  conditions_paiement?: string | null;
  penalites_retard?: string | null;
  reference?: string | null;
  description?: string | null;
  facture_ref?: string | null;
  motif?: string | null;
  entreprise?: {
    nom?: string; adresse?: string | null; telephone?: string | null; email?: string | null;
    ninea?: string | null; rccm?: string | null; regime_fiscal?: string | null; devise?: string; logo_url?: string | null; pays?: string | null;
  } | null;
}

const A4 = { w: 595.28, h: 841.89 };
const M = 42; // marge
const PRIMARY = rgb(0.31, 0.27, 0.9);
const GREY = rgb(0.45, 0.45, 0.45);
const LIGHT = rgb(0.9, 0.91, 0.92);
const DARK = rgb(0.1, 0.1, 0.12);
const GREEN = rgb(0.02, 0.59, 0.41);
const AMBER = rgb(0.85, 0.47, 0.02);

/** Les polices standard PDF n'acceptent que le jeu WinAnsi : on normalise les caractères hors jeu. */
export function winAnsi(s: unknown): string {
  return String(s ?? "")
    .replace(/[\u202F\u00A0\u2007]/g, " ")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\r\t]/g, " ")
    .replace(/[^\n\x20-\x7E\u00A1-\u00FF\u20AC\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u2026]/g, "");
}

export const fmtMoney = (n: number, devise = "FCFA") =>
  winAnsi(new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0)) + " " + devise);

export function fmtDate(d?: string | null): string {
  if (!d) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : winAnsi(d);
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of winAnsi(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth) { line = test; continue; }
      if (line) out.push(line);
      // mot plus long que la largeur : on le coupe
      let w = word;
      while (font.widthOfTextAtSize(w, size) > maxWidth && w.length > 1) {
        let i = w.length - 1;
        while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > maxWidth) i--;
        out.push(w.slice(0, i));
        w = w.slice(i);
      }
      line = w;
    }
    out.push(line);
  }
  return out;
}

export async function renderPdf(data: PdfData, logo?: { bytes: Uint8Array; type: "png" | "jpg" } | null): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const titles = { facture: "FACTURE", devis: "DEVIS", recu: "REÇU", avoir: "AVOIR" } as const;
  doc.setTitle(`${titles[data.type]} ${winAnsi(data.numero)}`);
  doc.setProducer("G-CRM");
  doc.setCreator("G-CRM — generate-pdf-server");

  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const devise = data.entreprise?.devise || "FCFA";
  const money = (n: number) => fmtMoney(n, devise);
  const country = resolveCountry(data.entreprise);
  const idLabel = country.idFiscal;

  let page: PDFPage = doc.addPage([A4.w, A4.h]);
  let y = A4.h - M;

  const text = (s: string, x: number, yy: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; align?: "left" | "right" } = {}) => {
    const size = o.size ?? 9.5, font = o.font ?? reg, t = winAnsi(s);
    const xx = o.align === "right" ? x - font.widthOfTextAtSize(t, size) : x;
    page.drawText(t, { x: xx, y: yy, size, font, color: o.color ?? DARK });
  };
  const footer = () => {
    const e = data.entreprise || {};
    const parts = [e.nom || "Mon Entreprise", e.adresse, e.telephone ? `Tél: ${e.telephone}` : "", e.email, e.ninea ? `${idLabel}: ${e.ninea}` : "", e.rccm ? `RCCM: ${e.rccm}` : ""].filter(Boolean) as string[];
    const lines = wrap(parts.join(" - "), reg, 7.5, A4.w - 2 * M);
    page.drawLine({ start: { x: M, y: M + 4 + lines.length * 9 }, end: { x: A4.w - M, y: M + 4 + lines.length * 9 }, thickness: 0.5, color: LIGHT });
    lines.forEach((l, i) => text(l, A4.w / 2 - reg.widthOfTextAtSize(l, 7.5) / 2, M - 2 + (lines.length - 1 - i) * 9, { size: 7.5, color: GREY }));
  };
  const ensure = (needed: number) => {
    if (y - needed < M + 40) {
      footer();
      page = doc.addPage([A4.w, A4.h]);
      y = A4.h - M;
    }
  };

  // ── En-tête : émetteur (gauche) / titre et références (droite)
  let leftY = y;
  if (logo) {
    try {
      const img: PDFImage = logo.type === "png" ? await doc.embedPng(logo.bytes) : await doc.embedJpg(logo.bytes);
      const s = img.scaleToFit(110, 50);
      page.drawImage(img, { x: M, y: leftY - s.height, width: s.width, height: s.height });
      leftY -= s.height + 8;
    } catch { /* logo illisible : ignoré */ }
  }
  const e = data.entreprise || {};
  text(e.nom || "Mon Entreprise", M, leftY - 12, { size: 13, font: bold, color: PRIMARY });
  leftY -= 26;
  for (const l of [e.adresse, e.telephone ? `Tél: ${e.telephone}` : "", e.email, e.ninea ? `${idLabel} : ${e.ninea}` : "", e.rccm ? `RCCM : ${e.rccm}` : "", e.regime_fiscal ? `Régime fiscal : ${e.regime_fiscal}` : ""].filter(Boolean) as string[]) {
    for (const w of wrap(l, reg, 8.5, 250)) { text(w, M, leftY, { size: 8.5, color: GREY }); leftY -= 11; }
  }

  const R = A4.w - M;
  let rightY = y - 22;
  text(titles[data.type], R, rightY, { size: 22, font: bold, color: PRIMARY, align: "right" });
  rightY -= 18;
  const refs: string[] = [`N° ${data.numero}`, `Date d'émission : ${fmtDate(data.date)}`];
  if (data.type === "facture" && data.date_livraison) refs.push(`Date de livraison : ${fmtDate(data.date_livraison)}`);
  if (data.type === "facture" && data.echeance) refs.push(`Échéance : ${fmtDate(data.echeance)}`);
  if (data.type === "devis" && data.validite_jours) refs.push(`Validité : ${data.validite_jours} jours`);
  if ((data.type === "facture" || data.type === "recu") && data.mode_paiement) refs.push(`Paiement : ${data.mode_paiement}`);
  if (data.type === "recu" && data.reference) refs.push(`Réf : ${data.reference}`);
  if (data.type === "avoir" && data.facture_ref) refs.push(`Facture : ${data.facture_ref}`);
  refs.forEach((r, i) => { text(r, R, rightY, { size: 9, font: i === 0 ? bold : reg, color: i === 0 ? DARK : GREY, align: "right" }); rightY -= 12; });

  y = Math.min(leftY, rightY) - 14;

  // ── Bloc client
  const c = data.clientDetails || {};
  const clientLines = [c.adresse, c.telephone ? `Tél: ${c.telephone}` : "", c.email, c.ninea ? `${idLabel} : ${c.ninea}` : ""].filter(Boolean) as string[];
  const boxH = 34 + clientLines.length * 11;
  page.drawRectangle({ x: M, y: y - boxH, width: 260, height: boxH, color: rgb(0.97, 0.97, 0.99), borderColor: LIGHT, borderWidth: 0.8 });
  text("CLIENT", M + 10, y - 13, { size: 7.5, font: bold, color: GREY });
  text(c.nom || data.client, M + 10, y - 26, { size: 11, font: bold });
  clientLines.forEach((l, i) => text(l, M + 10, y - 39 - i * 11, { size: 8.5, color: GREY }));
  y -= boxH + 20;

  const retenuePct = Number(data.retenue_source_pct) || 0;
  const retenue = data.montant_retenue ?? (retenuePct > 0 ? Math.round((data.montant_ht * retenuePct) / 100) : 0);
  const net = data.net_a_payer ?? data.montant_ttc - retenue;

  if (data.type === "recu") {
    page.drawRectangle({ x: M, y: y - 70, width: A4.w - 2 * M, height: 70, color: rgb(0.93, 0.99, 0.96), borderColor: GREEN, borderWidth: 1 });
    const lbl = "MONTANT ENCAISSÉ";
    text(lbl, A4.w / 2 - bold.widthOfTextAtSize(winAnsi(lbl), 9) / 2, y - 24, { size: 9, font: bold, color: GREEN });
    const amt = money(data.montant_ttc);
    text(amt, A4.w / 2 - bold.widthOfTextAtSize(amt, 24) / 2, y - 54, { size: 24, font: bold, color: GREEN });
    y -= 90;
    for (const [k, v] of [["Description", data.description], ["Facture associée", data.facture_ref]] as const) {
      if (!v) continue;
      for (const l of wrap(`${k} : ${v}`, reg, 9.5, A4.w - 2 * M)) { ensure(14); text(l, M, y); y -= 13; }
      y -= 4;
    }
  } else {
    // ── Tableau des lignes
    const cols = { nom: M + 6, qte: 330, pu: 410, tva: 455, tot: R - 6 };
    const header = () => {
      page.drawRectangle({ x: M, y: y - 20, width: A4.w - 2 * M, height: 20, color: PRIMARY });
      text("Désignation", cols.nom, y - 14, { size: 8.5, font: bold, color: rgb(1, 1, 1) });
      text("Qté", cols.qte, y - 14, { size: 8.5, font: bold, color: rgb(1, 1, 1), align: "right" });
      text("PU HT", cols.pu, y - 14, { size: 8.5, font: bold, color: rgb(1, 1, 1), align: "right" });
      text("TVA", cols.tva, y - 14, { size: 8.5, font: bold, color: rgb(1, 1, 1), align: "right" });
      text("Total HT", cols.tot, y - 14, { size: 8.5, font: bold, color: rgb(1, 1, 1), align: "right" });
      y -= 20;
    };
    header();
    const articles = Array.isArray(data.articles) ? data.articles : [];
    const groups = new Map<number, { base: number; tva: number }>();
    articles.forEach((a, idx) => {
      const q = Number(a.quantite) || 0, pu = Number(a.prix_unitaire) || 0;
      const rate = typeof a.tva_pct === "number" ? a.tva_pct : Number(data.tva_pct) || 0;
      const base = q * pu;
      const g = groups.get(rate) || { base: 0, tva: 0 };
      g.base += base; g.tva += (base * rate) / 100; groups.set(rate, g);

      const nameLines = wrap(a.nom || "-", reg, 9, cols.qte - cols.nom - 40);
      const h = Math.max(18, nameLines.length * 11 + 7);
      if (y - h < M + 40) { ensure(h + 20); header(); }
      if (idx % 2 === 1) page.drawRectangle({ x: M, y: y - h, width: A4.w - 2 * M, height: h, color: rgb(0.98, 0.98, 0.99) });
      nameLines.forEach((l, i) => text(l, cols.nom, y - 12 - i * 11, { size: 9 }));
      text(String(q), cols.qte, y - 12, { size: 9, align: "right" });
      text(money(pu), cols.pu, y - 12, { size: 9, align: "right" });
      text(`${rate}%`, cols.tva, y - 12, { size: 9, align: "right" });
      text(money(base), cols.tot, y - 12, { size: 9, align: "right" });
      y -= h;
      page.drawLine({ start: { x: M, y }, end: { x: R, y }, thickness: 0.4, color: LIGHT });
    });
    y -= 14;

    // ── Récap TVA (gauche) et totaux (droite)
    const rates = [...groups.keys()].sort((a, b) => a - b);
    const showRecap = rates.length > 1 || (rates.length === 1 && rates[0] > 0);
    const totalsRows: [string, string, PDFFont, ReturnType<typeof rgb>, number][] = [
      ["Total HT", money(data.montant_ht), reg, DARK, 9.5],
      ["Total TVA", money(data.montant_tva), reg, DARK, 9.5],
      [data.type === "avoir" ? "Total avoir TTC" : "Total TTC", money(data.montant_ttc), bold, PRIMARY, 12],
    ];
    if (retenuePct > 0) {
      totalsRows.push([`Retenue à la source (${retenuePct}%)`, `- ${money(retenue)}`, reg, AMBER, 9.5]);
      totalsRows.push(["Net à payer", money(net), bold, DARK, 12]);
    }
    const blockH = Math.max(totalsRows.length * 18, showRecap ? 18 + rates.length * 24 : 0) + 10;
    ensure(blockH);
    if (showRecap) {
      text("RÉCAPITULATIF TVA", M, y - 10, { size: 7.5, font: bold, color: GREY });
      let ry = y - 24;
      for (const r of rates) {
        const g = groups.get(r)!;
        text(`Base ${r}%`, M, ry, { size: 8.5, color: GREY }); text(money(g.base), M + 190, ry, { size: 8.5, align: "right" }); ry -= 11;
        text(`TVA ${r}%`, M, ry, { size: 8.5, color: GREY }); text(money(g.tva), M + 190, ry, { size: 8.5, align: "right" }); ry -= 13;
      }
    }
    const tx = 330;
    let ty = y - 12;
    totalsRows.forEach(([k, v, f, col, size], i) => {
      if (i === 2) page.drawLine({ start: { x: tx, y: ty + 13 }, end: { x: R, y: ty + 13 }, thickness: 1, color: PRIMARY });
      text(k, tx, ty, { size, font: f, color: col });
      text(v, R, ty, { size, font: f, color: col, align: "right" });
      ty -= size + 8;
    });
    y -= blockH;

    if (data.type === "avoir" && data.motif) {
      for (const l of wrap(`Motif : ${data.motif}`, reg, 9.5, A4.w - 2 * M)) { ensure(14); text(l, M, y); y -= 13; }
      y -= 4;
    }
  }

  {
    const final = retenuePct > 0 ? net : data.montant_ttc;
    const lead = { facture: "Arrêtée la présente facture", devis: "Arrêté le présent devis", recu: "Arrêté le présent reçu", avoir: "Arrêté le présent avoir" }[data.type];
    const words = montantEnLettres(final, devise);
    const sentence = `${lead} à la somme de : ${words.charAt(0).toUpperCase()}${words.slice(1)}${retenuePct > 0 && data.type === "facture" ? " (net à payer)" : ""}.`;
    y -= 4;
    for (const l of wrap(sentence, reg, 9, A4.w - 2 * M)) { ensure(13); text(l, M, y, { size: 9 }); y -= 12; }
    y -= 4;
  }

  if (data.notes) {
    y -= 6;
    for (const l of wrap(`Notes : ${data.notes}`, reg, 9, A4.w - 2 * M)) { ensure(13); text(l, M, y, { size: 9, color: GREY }); y -= 12; }
  }

  if (data.type === "facture") {
    const legal: string[] = [];
    if (data.conditions_paiement) legal.push(`Conditions de paiement : ${data.conditions_paiement}`);
    const pen = penalitesPourPays(data.penalites_retard, country);
    if (pen) legal.push(`Pénalités de retard : ${pen}`);
    if (retenuePct > 0) legal.push(`Retenue à la source : conformément au ${country.codeImpots}, une retenue à la source de ${retenuePct}% est appliquée sur le montant HT.`);
    if (data.entreprise?.regime_fiscal === "Exonéré") legal.push("TVA non applicable - entreprise non assujettie à la TVA.");
    if (legal.length) {
      y -= 10;
      for (const p of legal) for (const l of wrap(p, reg, 8, A4.w - 2 * M)) { ensure(11); text(l, M, y, { size: 8, color: GREY }); y -= 10; }
    }
    ensure(80);
    y -= 16;
    page.drawRectangle({ x: R - 190, y: y - 60, width: 190, height: 60, borderColor: LIGHT, borderWidth: 0.8, borderDashArray: [3, 3] });
    text("Signature & cachet de l'émetteur", R - 95 - reg.widthOfTextAtSize(winAnsi("Signature & cachet de l'émetteur"), 8) / 2, y - 52, { size: 8, color: GREY });
  }

  footer();
  const pages = doc.getPages();
  if (pages.length > 1) pages.forEach((p, i) => p.drawText(`${i + 1}/${pages.length}`, { x: A4.w - M - 14, y: M - 14, size: 7, font: reg, color: GREY }));
  return await doc.save();
}
