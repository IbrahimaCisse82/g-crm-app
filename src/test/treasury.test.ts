import { describe, it, expect } from 'vitest';
import { computeTreasury } from '@/lib/treasury';

const J = (type: string, montant: number, mode: string, compte?: string) => ({ type, montant, mode_paiement: mode, compte });
const wave = { id: 'w1', operateur: 'Wave', numero: '771112233', titulaire: 'Ibou', solde: 10000 };

describe('trésorerie', () => {
  it('compte les paiements Wave/Orange Money même sans compte Mobile Money créé (bug : Mobile Money = 0)', () => {
    const t = computeTreasury([J('Recette', 985000, 'Wave'), J('Recette', 1017500, 'Orange Money'), J('Recette', 17700, 'Virement'), J('Recette', 177000, 'Espèce')], []);
    expect(t.caisse.solde).toBe(177000);
    expect(t.banque.solde).toBe(17700);
    expect(t.mobileMoney).toBe(2002500);
    expect(t.nonRattaches.map(o => o.operateur).sort()).toEqual(['Orange Money', 'Wave']);
    expect(t.total).toBe(2197200);
  });
  it('rattache au compte de l\'opérateur s\'il est unique, avec son solde initial', () => {
    const t = computeTreasury([J('Recette', 5000, 'Wave'), J('Dépense', 2000, 'Wave')], [wave]);
    expect(t.comptes[0].sol).toBe(13000);
    expect(t.nonRattaches).toHaveLength(0);
  });
  it('le compte indiqué sur l\'écriture prime sur le mode, sans double comptage', () => {
    const t = computeTreasury([J('Recette', 1000, 'Wave', 'Caisse'), J('Recette', 2000, 'Espèce', 'Wave 771112233')], [wave]);
    expect(t.caisse.solde).toBe(1000);
    expect(t.comptes[0].sol).toBe(12000);
    expect(t.total).toBe(13000);
  });
  it('dépenses déduites', () => {
    const t = computeTreasury([J('Recette', 10000, 'Espèce'), J('Dépense', 4000, 'Espèce'), J('Dépense', 1000, 'Chèque')], []);
    expect(t.caisse.solde).toBe(6000);
    expect(t.banque.solde).toBe(-1000);
  });
});
