import { describe, it, expect } from 'vitest';
import { planifierRappels, idRappel, MAX_RAPPELS, HEURE_RAPPEL } from '@/lib/rappelsNatifs';
import { isNativeApp, isIosApp } from '@/lib/native';
import { isStandalone } from '@/lib/lastAccount';
import type { Tables } from '@/integrations/supabase/types';

type Facture = Tables<'factures'>;
const fmt = (n: number) => `${n} FCFA`;
const cli = () => 'Boutique Ndiaye & Fils';

const facture = (p: Partial<Facture>): Facture => ({
  id: 'f1', numero: 'FAC-2027-001', client_id: 'c1', statut: 'En attente',
  date_facture: '2027-01-02', date_echeance: '2027-01-10',
  montant_ht: 100000, montant_tva: 18000, montant_ttc: 118000, montant_regle: 0,
  ...p,
} as unknown as Facture);

describe('Application iPhone : rappels d’échéance', () => {
  const avant = new Date(2027, 0, 5, 12, 0, 0);

  it('programme le jour de l’échéance et 7 jours après, à 9 h', () => {
    const r = planifierRappels([facture({})], cli, fmt, avant);
    expect(r).toHaveLength(2);
    expect(r[0].title).toBe("Échéance aujourd'hui");
    expect(r[0].at.getDate()).toBe(10);
    expect(r[0].at.getHours()).toBe(HEURE_RAPPEL);
    expect(r[1].at.getDate()).toBe(17);
    expect(r[0].body).toContain('reste 118000 FCFA');
    expect(r[0].body).toContain('Boutique Ndiaye & Fils');
  });

  it('ne garde que le reste dû et ignore les factures soldées ou annulées', () => {
    expect(planifierRappels([facture({ montant_regle: 18000, statut: 'Partielle' })], cli, fmt, avant)[0].body).toContain('reste 100000 FCFA');
    expect(planifierRappels([facture({ statut: 'Payée', montant_regle: 118000 })], cli, fmt, avant)).toHaveLength(0);
    expect(planifierRappels([facture({ statut: 'Annulée' })], cli, fmt, avant)).toHaveLength(0);
    expect(planifierRappels([facture({ date_echeance: null })], cli, fmt, avant)).toHaveLength(0);
  });

  it('ne programme rien dans le passé', () => {
    const apres = new Date(2027, 0, 12, 8, 0, 0);
    const r = planifierRappels([facture({})], cli, fmt, apres);
    expect(r).toHaveLength(1);
    expect(r[0].title).toBe('Facture en retard de 7 jours');
    expect(planifierRappels([facture({})], cli, fmt, new Date(2027, 0, 20))).toHaveLength(0);
  });

  it('reste sous la limite iOS de 64 notifications, les plus proches d’abord', () => {
    const many = Array.from({ length: 50 }, (_, i) => facture({ id: `f${i}`, date_echeance: `2027-02-${String((i % 28) + 1).padStart(2, '0')}` }));
    const r = planifierRappels(many, cli, fmt, avant);
    expect(r.length).toBe(MAX_RAPPELS);
    for (let i = 1; i < r.length; i++) expect(r[i].at.getTime()).toBeGreaterThanOrEqual(r[i - 1].at.getTime());
  });

  it('donne des identifiants entiers stables et distincts', () => {
    expect(idRappel('abc', 'jour')).toBe(idRappel('abc', 'jour'));
    expect(idRappel('abc', 'jour')).not.toBe(idRappel('abc', 'retard'));
    const id = idRappel('3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90', 'retard');
    expect(Number.isInteger(id) && id > 0 && id <= 2_147_483_647).toBe(true);
  });
});

describe('Site web : le pont natif reste sans effet', () => {
  it('ne se croit pas dans l’application iPhone', () => {
    expect(isNativeApp()).toBe(false);
    expect(isIosApp()).toBe(false);
    expect(typeof isStandalone()).toBe('boolean');
  });
});
