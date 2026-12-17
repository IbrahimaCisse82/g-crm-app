import { describe, it, expect } from 'vitest';
import { stockShortage } from '@/lib/validation';
import { intlPhone } from '@/pages/RelancesPage';

describe('stock', () => {
  const produits = [{ nom: 'Café robusta', suivi_stock: true, stock_qte: 10, unite: 'kg' }, { nom: 'Transport', suivi_stock: false, stock_qte: 0 }];
  it('bloque une facture qui dépasse le stock', () => {
    expect(stockShortage([{ nom: 'café ROBUSTA', quantite: 12 }], produits)).toMatch(/Stock insuffisant/);
  });
  it('accepte dans la limite et ignore les articles non suivis', () => {
    expect(stockShortage([{ nom: 'Café robusta', quantite: 10 }, { nom: 'Transport', quantite: 5 }], produits)).toBeNull();
  });
  it('tient compte des quantités déjà facturées lors d’une modification', () => {
    expect(stockShortage([{ nom: 'Café robusta', quantite: 14 }], produits, [{ nom: 'Café robusta', quantite: 5 }])).toBeNull();
  });
});

describe('relances : numéro international', () => {
  it('ajoute l’indicatif du pays', () => {
    expect(intlPhone('77 222 33 44')).toBe('221772223344');
    expect(intlPhone('+221 77 222 33 44')).toBe('221772223344');
    expect(intlPhone('70 12 34 56', '226')).toBe('22670123456');
    expect(intlPhone('abc')).toBeNull();
  });
});
