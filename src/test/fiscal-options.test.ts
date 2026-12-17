import { describe, it, expect } from 'vitest';
import { fiscalOptions, lignesFiscales } from '@/lib/fiscalOptions';
import { computeDocumentTotals } from '@/lib/invoiceCalc';

describe('options fiscales', () => {
  it('anciens comptes : TVA et BRS actives', () => {
    expect(fiscalOptions({ tva: 18 })).toEqual({ tva: true, brs: true, taux: 18 });
    expect(fiscalOptions(null)).toEqual({ tva: true, brs: true, taux: 18 });
  });
  it('non assujetti : taux 0 et lignes sans TVA', () => {
    const o = fiscalOptions({ assujetti_tva: false, brs_active: false, tva: 18 });
    expect(o).toEqual({ tva: false, brs: false, taux: 0 });
    const lines = lignesFiscales([{ nom: 'A', quantite: 2, prix_unitaire: 1000, tva_pct: 18 }], o);
    const t = computeDocumentTotals(lines, o.taux);
    expect(t.totalTVA).toBe(0);
    expect(t.totalTTC).toBe(2000);
  });
  it('régime « Exonéré » vaut non assujetti', () => {
    expect(fiscalOptions({ regime_fiscal: 'Exonéré', tva: 18 }).tva).toBe(false);
  });
});
