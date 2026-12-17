/**
 * Options fiscales choisies par l'entreprise (assistant d'accueil ou « Entreprise & modules ») :
 * - TVA : facturer avec ou sans TVA (entreprise non assujettie) ;
 * - BRS : clients pouvant appliquer une retenue à la source ou non.
 * Quand une option est désactivée, l'appli n'affiche plus rien qui s'y rapporte.
 * Absence de réglage (anciens comptes) = options actives, comme avant.
 */
export interface FiscalSource {
  assujetti_tva?: boolean | null;
  brs_active?: boolean | null;
  tva?: number | null;
  regime_fiscal?: string | null;
}

export interface FiscalOptions { tva: boolean; brs: boolean; taux: number }

export function fiscalOptions(e: FiscalSource | null | undefined): FiscalOptions {
  const tva = e?.assujetti_tva !== false && e?.regime_fiscal !== 'Exonéré';
  return { tva, brs: e?.brs_active !== false, taux: tva ? Number(e?.tva ?? 18) : 0 };
}

/** Lignes d'un document d'une entreprise non assujettie : aucune TVA, quel que soit le taux mémorisé. */
export function lignesFiscales<T extends { tva_pct?: number }>(lines: T[], o: FiscalOptions): T[] {
  return o.tva ? lines : lines.map(l => ({ ...l, tva_pct: 0 }));
}
