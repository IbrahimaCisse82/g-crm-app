import { describe, it, expect } from 'vitest';
import { stockShortage } from '@/lib/validation';
import { e164Digits, formatPhone, phoneError, parsePhone } from '@/lib/phone';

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

describe('téléphones internationaux', () => {
  it('ajoute l’indicatif du pays de l’entreprise aux numéros locaux', () => {
    expect(e164Digits('77 222 33 44')).toBe('221772223344');
    expect(e164Digits('70 12 34 56', 'BF')).toBe('22670123456');
  });
  it('garde l’indicatif d’un numéro étranger', () => {
    expect(e164Digits('+225 07 08 09 10 11')).toBe('2250708091011');
    expect(e164Digits('+33 6 12 34 56 78')).toBe('33612345678');
    expect(e164Digits('0033 6 12 34 56 78')).toBe('33612345678');
    expect(e164Digits('221776303019')).toBe('221776303019');
  });
  it('formate et contrôle la longueur selon le pays', () => {
    expect(formatPhone('SN', '776303019')).toBe('+221 77 630 30 19');
    expect(formatPhone('FR', '0612345678')).toBe('+33 6 12 34 56 78');
    expect(formatPhone('CI', '0708091011')).toBe('+225 07 08 09 10 11');
    expect(phoneError('+221 77 63')).toMatch(/Sénégal/);
    expect(phoneError('+223 76 12 34 56')).toBeNull();
    expect(phoneError('abc')).toBeTruthy();
    expect(parsePhone('+225 07 08 09 10 11').iso).toBe('CI');
  });
});

import { stockShortage as sS } from '@/lib/validation';
describe('message de stock insuffisant', () => {
  it('quantités en français, demandé et disponible', () => {
    const msg = sS([{ nom: 'Riz', quantite: 25 }], [{ nom: 'Riz', suivi_stock: true, stock_qte: 17.5, unite: 'sac' }] as never, []);
    expect(msg).toContain('25 demandé(s)');
    expect(msg).toContain('17,5 sac disponible(s)');
  });
});
