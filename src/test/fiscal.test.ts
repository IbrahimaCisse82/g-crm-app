import { describe, it, expect } from 'vitest';
import { nombreEnLettres, montantEnLettres, resolveCountry, penalitesPourPays, montantDu, COUNTRIES } from '@/lib/fiscal';
import { errorMessage } from '@/lib/errors';
import { computePayment } from '@/lib/invoiceCalc';

describe('montant en lettres', () => {
  it.each([
    [0, 'zéro'], [1, 'un'], [16, 'seize'], [17, 'dix-sept'], [21, 'vingt et un'], [22, 'vingt-deux'],
    [70, 'soixante-dix'], [71, 'soixante et onze'], [72, 'soixante-douze'], [80, 'quatre-vingts'],
    [81, 'quatre-vingt-un'], [91, 'quatre-vingt-onze'], [99, 'quatre-vingt-dix-neuf'],
    [100, 'cent'], [101, 'cent un'], [200, 'deux cents'], [201, 'deux cent un'],
    [1000, 'mille'], [1001, 'mille un'], [2000, 'deux mille'], [80000, 'quatre-vingt mille'],
    [200000, 'deux cent mille'], [660000, 'six cent soixante mille'], [690000, 'six cent quatre-vingt-dix mille'],
    [1_000_000, 'un million'], [2_500_000, 'deux millions cinq cent mille'],
    [200_000_000, 'deux cents millions'], [1_716_000, 'un million sept cent seize mille'],
  ])('%i → %s', (n, w) => {
    expect(nombreEnLettres(n)).toBe(w);
  });
  it('ajoute la devise', () => {
    expect(montantEnLettres(660000, 'FCFA')).toBe('six cent soixante mille francs CFA');
  });
});

describe('pays de l\'entreprise', () => {
  it('déduit le Burkina Faso de l\'adresse (même mal orthographiée)', () => {
    expect(resolveCountry({ adresse: 'Ouagadougo,Burkina Faso' }).idFiscal).toBe('IFU/NINEA');
  });
  it('colonne pays prioritaire', () => {
    expect(resolveCountry({ pays: 'CI', adresse: 'Dakar' }).code).toBe('CI');
  });
  it('Sénégal par défaut', () => {
    expect(resolveCountry({ adresse: null }).idFiscal).toBe('NINEA');
    expect(resolveCountry(null).code).toBe('SN');
  });
  it('remplace les pénalités COCC hors Sénégal, garde un texte personnalisé', () => {
    const cocc = COUNTRIES.SN.penalitesDefaut;
    expect(penalitesPourPays(cocc, COUNTRIES.BF)).toBe(COUNTRIES.BF.penalitesDefaut);
    expect(penalitesPourPays(cocc, COUNTRIES.SN)).toBe(cocc);
    expect(penalitesPourPays('2 % par mois', COUNTRIES.BF)).toBe('2 % par mois');
  });
});

describe('retenue à la source au paiement', () => {
  const facture = { montant_ttc: 690000, montant_retenue: 30000, net_a_payer: 660000 };
  it('le montant dû est le net à payer', () => {
    expect(montantDu(facture)).toBe(660000);
    expect(montantDu({ montant_ttc: 690000, montant_retenue: 30000, net_a_payer: null })).toBe(660000);
    expect(montantDu({ montant_ttc: 118000 })).toBe(118000);
  });
  it('payer le net solde la facture', () => {
    expect(computePayment(montantDu(facture), 0, 660000)).toMatchObject({ isFullyPaid: true, statut: 'Payée' });
  });
  it('on ne peut pas encaisser plus que le net', () => {
    expect(() => computePayment(montantDu(facture), 0, 690000)).toThrow(/reste dû/);
  });
});

describe('messages d\'erreur', () => {
  it('lit le message d\'une erreur PostgREST (objet non Error)', () => {
    expect(errorMessage({ code: 'P0001', message: 'Une facture payée ne peut pas être supprimée.' })).toBe('Une facture payée ne peut pas être supprimée.');
    expect(errorMessage({ code: '23514', message: 'new row violates check constraint' })).toMatch(/refusée par la base/);
    expect(errorMessage(new Error('Failed to fetch'))).toMatch(/Connexion impossible/);
    expect(errorMessage(undefined, 'Erreur X')).toBe('Erreur X');
  });
});
