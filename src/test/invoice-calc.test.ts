import { describe, it, expect } from 'vitest';
import { computeDocumentTotals, computePayment } from '@/lib/invoiceCalc';

describe('calculs facture (HT, TVA, BRS, net à payer)', () => {
  it('taux unique 18 %', () => {
    const t = computeDocumentTotals([{ quantite: 2, prix_unitaire: 50_000 }], 18);
    expect(t.totalHT).toBe(100_000);
    expect(t.totalTVA).toBe(18_000);
    expect(t.totalTTC).toBe(118_000);
    expect(t.montantRetenue).toBe(0);
    expect(t.netAPayer).toBe(118_000);
  });

  it('taux spécifique par ligne et récapitulatif par taux', () => {
    const t = computeDocumentTotals(
      [
        { quantite: 1, prix_unitaire: 100_000 },          // 18 % par défaut
        { quantite: 4, prix_unitaire: 25_000, tva_pct: 0 }, // exonéré
        { quantite: 1, prix_unitaire: 10_000, tva_pct: 10 },
      ],
      18,
    );
    expect(t.totalHT).toBe(210_000);
    expect(t.totalTVA).toBe(19_000);
    expect(t.tvaParTaux.map(g => g.rate)).toEqual([0, 10, 18]);
    expect(t.tvaParTaux[0]).toEqual({ rate: 0, base: 100_000, tva: 0 });
  });

  it('retenue à la source 5 % (BRS) calculée sur le HT', () => {
    const t = computeDocumentTotals([{ quantite: 1, prix_unitaire: 1_000_000 }], 18, 5);
    expect(t.totalTTC).toBe(1_180_000);
    expect(t.montantRetenue).toBe(50_000);
    expect(t.netAPayer).toBe(1_130_000);
  });

  it('arrondi FCFA à l\'unité sur la TVA et la retenue', () => {
    const t = computeDocumentTotals([{ quantite: 3, prix_unitaire: 333 }], 18, 5);
    expect(t.totalHT).toBe(999);
    expect(t.totalTVA).toBe(180); // 179,82
    expect(t.montantRetenue).toBe(50); // 49,95
    expect(t.netAPayer).toBe(999 + 180 - 50);
  });

  it('lignes vides ou incomplètes comptées à 0', () => {
    const t = computeDocumentTotals([{ quantite: null, prix_unitaire: 1000 }, {}], 18);
    expect(t.totalTTC).toBe(0);
  });

  it('retenue négative ignorée', () => {
    expect(computeDocumentTotals([{ quantite: 1, prix_unitaire: 1000 }], 0, -5).montantRetenue).toBe(0);
  });
});

describe('répartition d\'un encaissement', () => {
  it('paiement partiel', () => {
    expect(computePayment(118_000, 0, 50_000)).toMatchObject({ newRegle: 50_000, isFullyPaid: false, statut: 'Partielle' });
  });
  it('solde du reste dû', () => {
    expect(computePayment(118_000, 50_000, 68_000)).toMatchObject({ newRegle: 118_000, isFullyPaid: true, statut: 'Payée' });
  });
  it('refuse un montant supérieur au reste dû', () => {
    expect(() => computePayment(118_000, 100_000, 20_000)).toThrow(/reste dû/);
  });
  it('refuse un montant nul ou négatif', () => {
    expect(() => computePayment(1000, 0, 0)).toThrow(/invalide/);
    expect(() => computePayment(1000, 0, -10)).toThrow(/invalide/);
  });
});

describe('BRS sur les seules prestations de services', () => {
  it('exclut les marchandises de la base de la retenue', () => {
    const t = computeDocumentTotals([
      { quantite: 2, prix_unitaire: 15000, tva_pct: 18, service: false },
      { quantite: 1, prix_unitaire: 50000, tva_pct: 0, service: true },
    ], 18, 5);
    expect(t.totalHT).toBe(80000);
    expect(t.baseRetenue).toBe(50000);
    expect(t.montantRetenue).toBe(2500);
    expect(t.netAPayer).toBe(85400 - 2500);
  });
  it('facture de marchandises seules : aucune retenue', () => {
    expect(computeDocumentTotals([{ quantite: 3, prix_unitaire: 1000, service: false }], 18, 5).montantRetenue).toBe(0);
  });
  it('sans marquage : base = tout le HT (anciens appels)', () => {
    expect(computeDocumentTotals([{ quantite: 1, prix_unitaire: 10000 }], 18, 5).montantRetenue).toBe(500);
  });
});
