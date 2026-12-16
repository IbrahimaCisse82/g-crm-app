import { describe, it, expect } from 'vitest';
import { isValidEmail, isValidPhone, montantAvoirable } from '@/lib/validation';

describe('validation des formulaires', () => {
  it('e-mail', () => {
    expect(isValidEmail('')).toBe(true);
    expect(isValidEmail('ibou@growhub.sn')).toBe(true);
    expect(isValidEmail('pas-un-email')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
  });
  it('téléphone / Mobile Money', () => {
    expect(isValidPhone('77 123 45 67')).toBe(true);
    expect(isValidPhone('+226 70 00 00 00')).toBe(true);
    expect(isValidPhone('abc')).toBe(false);
    expect(isValidPhone('1234')).toBe(false);
  });
  it('plafond des avoirs', () => {
    expect(montantAvoirable(159000, [])).toBe(159000);
    expect(montantAvoirable(295000, [{ montant_ttc: 50000 }, { montant_ttc: null }])).toBe(245000);
    expect(montantAvoirable(100000, [{ montant_ttc: 150000 }])).toBe(0);
  });
});

import { todayISO, isWholeFcfa, checkDocDate, maxDate, soldeDisponible, sameNumber } from '@/lib/validation';

describe('règles de gestion', () => {
  it('montant entier en FCFA', () => {
    expect(isWholeFcfa(1)).toBe(true);
    expect(isWholeFcfa(0.4)).toBe(false);
    expect(isWholeFcfa(0)).toBe(false);
    expect(isWholeFcfa(-5)).toBe(false);
    expect(isWholeFcfa(NaN)).toBe(false);
  });
  it('date de pièce', () => {
    const today = '2026-12-16';
    expect(checkDocDate('2026-12-16', 'La date', { today })).toBeNull();
    expect(checkDocDate('2030-06-01', 'La date', { today })).toMatch(/futur/);
    expect(checkDocDate('2019-01-01', 'La date', { today, notBefore: '2026-12-11', notBeforeReason: 'dernière facture' })).toMatch(/11\/12\/2026/);
    expect(checkDocDate('', 'La date', { today })).toMatch(/obligatoire/);
  });
  it('outils', () => {
    expect(todayISO(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(maxDate(['2026-03-23', null, '2026-12-16', '2026-12-11'])).toBe('2026-12-16');
    expect(soldeDisponible({ caisse: { solde: 272000 }, banque: { solde: 17700 }, mobileMoney: 2054000 }, 'Espèce').solde).toBe(272000);
    expect(soldeDisponible({ caisse: { solde: 0 }, banque: { solde: 17700 }, mobileMoney: 0 }, 'Chèque').support).toBe('la banque');
    expect(sameNumber('70 000 00 00', '70.000.00-00')).toBe(true);
  });
});
