/**
 * Calculs fiscaux d'un document commercial (facture, devis, avoir).
 * Source unique utilisée par les pages et testée par Vitest.
 *
 * Règles :
 * - TVA calculée ligne par ligne (taux spécifique de la ligne, sinon taux par défaut).
 * - TVA totale arrondie à l'unité (FCFA, pas de centimes).
 * - Retenue à la source (BRS) calculée sur le HT des prestations de services seulement (lignes marquées
 *   service: false exclues, ex. marchandises) ; sans marquage, sur tout le HT ; arrondie à l'unité.
 * - Net à payer = TTC − retenue.
 */
export interface CalcLine {
  quantite?: number | null;
  prix_unitaire?: number | null;
  tva_pct?: number | null;
  /** false = bien / marchandise (hors base de la BRS) ; true ou absent = prestation de services */
  service?: boolean;
}

export interface DocumentTotals {
  totalHT: number;
  totalTVA: number;
  totalTTC: number;
  montantRetenue: number;
  /** HT soumis à la retenue (prestations de services) */
  baseRetenue: number;
  netAPayer: number;
  /** Bases et TVA regroupées par taux, triées par taux croissant */
  tvaParTaux: { rate: number; base: number; tva: number }[];
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

export function computeDocumentTotals(
  lines: CalcLine[],
  defaultTvaPct: number,
  retenuePct = 0,
): DocumentTotals {
  const groups = new Map<number, { base: number; tva: number }>();
  let totalHT = 0;
  let tvaBrute = 0;
  let baseServices = 0;

  for (const l of lines) {
    const base = num(l.quantite) * num(l.prix_unitaire);
    const rate = typeof l.tva_pct === 'number' && Number.isFinite(l.tva_pct) ? l.tva_pct : num(defaultTvaPct);
    const tva = (base * rate) / 100;
    totalHT += base;
    tvaBrute += tva;
    if (l.service !== false) baseServices += base;
    const g = groups.get(rate) || { base: 0, tva: 0 };
    g.base += base;
    g.tva += tva;
    groups.set(rate, g);
  }

  totalHT = Math.round(totalHT);
  const totalTVA = Math.round(tvaBrute);
  const totalTTC = totalHT + totalTVA;
  const pct = Math.max(0, num(retenuePct));
  const baseRetenue = Math.round(baseServices);
  const montantRetenue = pct > 0 ? Math.round((baseRetenue * pct) / 100) : 0;

  return {
    totalHT,
    totalTVA,
    totalTTC,
    montantRetenue,
    baseRetenue,
    netAPayer: totalTTC - montantRetenue,
    tvaParTaux: Array.from(groups.entries())
      .sort(([a], [b]) => a - b)
      .map(([rate, g]) => ({ rate, base: Math.round(g.base), tva: Math.round(g.tva) })),
  };
}

/** Répartition d'un encaissement sur une facture (total ou partiel). */
export function computePayment(montantTTC: number, dejaRegle: number, amount: number) {
  // FCFA : on raisonne en francs entiers (un reliquat de centimes ne bloque jamais une facture).
  const reste = Math.round(montantTTC - (dejaRegle || 0));
  if (!amount || !Number.isFinite(amount) || amount <= 0) throw new Error('Montant invalide');
  if (amount > reste) throw new Error('Le montant ne peut pas dépasser le reste dû');
  const newRegle = (dejaRegle || 0) + amount;
  const isFullyPaid = Math.round(montantTTC - newRegle) <= 0;
  return { reste, newRegle, isFullyPaid, statut: (isFullyPaid ? 'Payée' : 'Partielle') as 'Payée' | 'Partielle' };
}
