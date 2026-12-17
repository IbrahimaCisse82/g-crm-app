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

import { isWholeAmount, lineError, norm } from '@/lib/validation';
import { computePayment, computeDocumentTotals } from '@/lib/invoiceCalc';

describe('montants entiers en FCFA (test du 17/12)', () => {
  it('refuse les prix avec centimes', () => {
    expect(isWholeAmount(25000)).toBe(true);
    expect(isWholeAmount(0)).toBe(true);
    expect(isWholeAmount(25000.4)).toBe(false);
    expect(isWholeAmount(-1)).toBe(false);
    expect(lineError({ quantite: 1, prix_unitaire: 10000.5 })).toMatch(/entier/);
    expect(lineError({ quantite: 0.5, prix_unitaire: 150000 })).toBeNull();
    expect(lineError({ quantite: 0, prix_unitaire: 1000 })).toMatch(/quantité/);
  });
  it('arrondit le HT quand la quantité est fractionnaire', () => {
    const t = computeDocumentTotals([{ quantite: 0.5, prix_unitaire: 25001, tva_pct: 18 }], 18);
    expect(Number.isInteger(t.totalHT)).toBe(true);
    expect(Number.isInteger(t.totalTTC)).toBe(true);
  });
  it('un reliquat de centimes ne bloque pas une facture', () => {
    const r = computePayment(88500, 88000.4, 500);
    expect(r.isFullyPaid).toBe(true);
  });
  it('compare les noms sans tenir compte de la casse ni des accents', () => {
    expect(norm('  TEST  E2E Conseil ')).toBe(norm('test e2e conseil'));
    expect(norm('Élodie')).toBe(norm('elodie'));
  });
});

import { companyError, isValidIdFiscal, isValidRccm } from '@/lib/validation';
describe('informations entreprise', () => {
  it('refuse un NINEA ou un RCCM sans chiffres', () => {
    expect(isValidIdFiscal('COFEEL IMPORT EXPORT')).toBe(false);
    expect(isValidIdFiscal('005689723 2V2')).toBe(true);
    expect(isValidRccm('abc')).toBe(false);
    expect(isValidRccm('SN-DKR-2020-B-12345')).toBe(true);
  });
  it('borne la TVA entre 0 et 100 %', () => {
    expect(companyError({ tva: 150 })?.field).toBe('tva');
    expect(companyError({ tva: -5 })?.field).toBe('tva');
    expect(companyError({ tva: 18 })).toBeNull();
  });
  it('refuse un téléphone invalide et une devise vide', () => {
    expect(companyError({ telephone: 'abc' })?.field).toBe('telephone');
    expect(companyError({ devise: '' })?.field).toBe('devise');
  });
});

describe('numéros identiques', () => {
  it("reconnaît un numéro avec ou sans indicatif", () => {
    expect(sameNumber('+221 77 222 33 44', '77 222 33 44')).toBe(true);
    expect(sameNumber('00221772223344', '772223344')).toBe(true);
    expect(sameNumber('77 222 33 44', '78 222 33 44')).toBe(false);
  });
});

import { echeanceParDefaut } from '@/lib/validation';
describe('échéance par défaut', () => {
  it('ajoute le délai des conditions de paiement', () => {
    expect(echeanceParDefaut('2026-12-17', 'Paiement à 30 jours')).toBe('2027-01-16');
    expect(echeanceParDefaut('2026-12-17', 'Comptant')).toBeNull();
  });
});
