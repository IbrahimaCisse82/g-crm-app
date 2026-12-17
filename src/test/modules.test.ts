import { describe, it, expect } from 'vitest';
import { activeModules, isSectionEnabled } from '@/lib/modules';

describe('modules activables', () => {
  it('active tout pour un compte existant (liste absente)', () => {
    expect([...activeModules(null)].sort()).toEqual(['achats', 'depenses', 'rapports', 'relances', 'stock', 'tresorerie', 'ventes']);
  });
  it('garde toujours Ventes et ignore les modules inconnus', () => {
    expect([...activeModules(['depenses', 'inconnu'])].sort()).toEqual(['depenses', 'ventes']);
  });
  it('masque les écrans d’un module désactivé', () => {
    const m = activeModules(['ventes']);
    expect(isSectionEnabled('journal', m)).toBe(false);
    expect(isSectionEnabled('depenses', m)).toBe(false);
    expect(isSectionEnabled('factures', m)).toBe(true);
  });
});
