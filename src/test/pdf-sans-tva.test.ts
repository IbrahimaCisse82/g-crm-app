import { describe, it, expect } from 'vitest';
import { generatePdfHtml } from '@/utils/generatePdf';

const sans = {
  type: 'facture' as const, numero: 'FAC-2026-00009', date: '2026-12-17', client: 'Client',
  articles: [{ nom: 'Sac de riz', quantite: 2, prix_unitaire: 15000, tva_pct: 0 }],
  montant_ht: 30000, montant_tva: 0, montant_ttc: 30000, tva_pct: 0, retenue_source_pct: 0,
  entreprise: { nom: 'Boutique', assujetti_tva: false },
};

describe('PDF d\'une entreprise non assujettie à la TVA', () => {
  const html = generatePdfHtml(sans);
  it('aucune colonne ni total de TVA', () => {
    expect(html).not.toMatch(/<th class="right">TVA<\/th>/);
    expect(html).not.toContain('Total TVA');
    expect(html).not.toContain('Total TTC');
    expect(html).not.toContain('Récapitulatif TVA');
  });
  it('mention « TVA non applicable »', () => {
    expect(html).toContain('TVA non applicable');
  });
  it('pas de retenue à la source', () => {
    expect(html).not.toContain('Retenue à la source');
  });
  it('une ancienne facture avec TVA garde sa TVA', () => {
    const h = generatePdfHtml({ ...sans, montant_tva: 5400, montant_ttc: 35400, tva_pct: 18, articles: [{ nom: 'A', quantite: 2, prix_unitaire: 15000, tva_pct: 18 }] });
    expect(h).toContain('Total TVA');
  });
});
