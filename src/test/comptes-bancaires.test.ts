import { describe, it, expect } from 'vitest';
import { computeTreasury, comptesPourMode, libelleCompte } from '@/lib/treasury';
import { soldeDisponible } from '@/lib/validation';

const wave = { id: 'w', operateur: 'Wave', numero: '77 000 00 00', solde: 10000 };
const cbao = { id: 'c', operateur: 'CBAO', numero: 'SN012 0001', solde: 500000, type_compte: 'banque' };
const ecobank = { id: 'e', operateur: 'Ecobank', numero: 'SN055 0002', solde: 0, type_compte: 'banque' };
const r = (montant: number, mode: string, compte?: string) => ({ type: 'Recette', montant, mode_paiement: mode, compte: compte ?? null });
const d = (montant: number, mode: string, compte?: string) => ({ type: 'Dépense', montant, mode_paiement: mode, compte: compte ?? null });

describe('comptes bancaires', () => {
  it('sans compte bancaire créé : virements et chèques sur la ligne « Banque » (comme avant)', () => {
    const t = computeTreasury([r(100000, 'Virement'), d(30000, 'Chèque')], [wave]);
    expect(t.banque.solde).toBe(70000);
    expect(t.banques).toHaveLength(0);
    expect(t.banqueTotal).toBe(70000);
    expect(t.total).toBe(70000 + 10000);
  });

  it('un seul compte bancaire : les virements sans compte y vont, solde initial compris', () => {
    const t = computeTreasury([r(100000, 'Virement'), d(30000, 'Chèque'), r(5000, 'Wave')], [wave, cbao]);
    expect(t.banques[0].sol).toBe(500000 + 70000);
    expect(t.banque.solde).toBe(0);
    expect(t.banqueTotal).toBe(570000);
    expect(t.mobileMoney).toBe(15000); // la banque ne compte pas dans Mobile Money
    expect(t.comptes.map(c => c.mm.id)).toEqual(['w']);
  });

  it('plusieurs comptes : l’écriture qui désigne un compte y va, les autres restent non rattachées', () => {
    const t = computeTreasury([
      r(200000, 'Virement', libelleCompte(ecobank)),
      d(50000, 'Chèque', libelleCompte(cbao)),
      r(80000, 'Virement'),
    ], [wave, cbao, ecobank]);
    const sol = Object.fromEntries(t.banques.map(b => [b.mm.id, b.sol]));
    expect(sol).toEqual({ c: 450000, e: 200000 });
    expect(t.banque.solde).toBe(80000);
    expect(t.banqueTotal).toBe(730000);
  });

  it('un compte bancaire ne capte pas les paiements Mobile Money', () => {
    const t = computeTreasury([r(9000, 'Wave')], [cbao]);
    expect(t.banques[0].sol).toBe(500000);
    expect(t.nonRattaches[0]).toMatchObject({ operateur: 'Wave', sol: 9000 });
  });

  it('choix du compte selon le mode de paiement', () => {
    const all = [wave, cbao, ecobank];
    expect(comptesPourMode(all, 'Virement').map(c => c.id)).toEqual(['c', 'e']);
    expect(comptesPourMode(all, 'Chèque').map(c => c.id)).toEqual(['c', 'e']);
    expect(comptesPourMode(all, 'Wave').map(c => c.id)).toEqual(['w']);
    expect(comptesPourMode(all, 'Espèce')).toEqual([]);
  });

  it('solde disponible pour un chèque : toutes les banques', () => {
    const t = computeTreasury([r(100000, 'Virement')], [cbao, ecobank]);
    expect(soldeDisponible(t, 'Chèque').solde).toBe(600000);
  });
});
