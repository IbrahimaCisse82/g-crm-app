import { describe, it, expect } from 'vitest';
import { activiteOf, catalogueLabel, typeParDefaut, modulesPourActivite } from '@/lib/activite';

describe('activité de l\'entreprise', () => {
  it('anciens comptes : les deux', () => {
    expect(activiteOf(null)).toBe('mixte');
    expect(activiteOf({ activite: 'autre' })).toBe('mixte');
  });
  it('libellés et type par défaut', () => {
    expect(catalogueLabel('services')).toBe('Services');
    expect(catalogueLabel('produits')).toBe('Produits');
    expect(typeParDefaut('produits')).toBe('Produit');
    expect(typeParDefaut('services')).toBe('Service');
  });
  it('services seuls : pas de module Stock proposé', () => {
    expect(modulesPourActivite('services', new Set(['ventes', 'stock'])).has('stock')).toBe(false);
    expect(modulesPourActivite('produits', new Set(['ventes'])).has('stock')).toBe(true);
  });
});
