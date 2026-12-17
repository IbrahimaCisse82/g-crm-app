import { describe, it, expect } from 'vitest';
import { generatePdfHtml } from '@/utils/generatePdf';

const base = {
  type: 'facture' as const, numero: 'FAC-2026-00001', date: '2026-12-17', client: 'Client',
  articles: [{ nom: 'Service', quantite: 1, prix_unitaire: 1000 }], montant_ht: 1000, montant_tva: 180, montant_ttc: 1180, tva_pct: 18,
  entreprise: { nom: 'COFEEL', regime_fiscal: 'Réel' },
};

describe('PDF facture : régime fiscal et signature', () => {
  it("n'affiche plus le régime fiscal", () => {
    expect(generatePdfHtml(base)).not.toMatch(/Régime/);
  });
  it('imprime la signature électronique quand elle existe', () => {
    const html = generatePdfHtml({ ...base, entreprise: { ...base.entreprise, signature_data_url: 'data:image/png;base64,AAAA' } });
    expect(html).toContain('class="signature-img"');
  });
  it("refuse une adresse d'image qui n'est pas une image intégrée", () => {
    const html = generatePdfHtml({ ...base, entreprise: { ...base.entreprise, signature_data_url: 'javascript:alert(1)' } });
    expect(html).not.toContain('signature-img"');
  });
});
