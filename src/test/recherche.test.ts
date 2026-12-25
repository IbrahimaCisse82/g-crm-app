import { describe, it, expect } from 'vitest';
import { correspond, normaliser } from '@/lib/recherche';

describe('recherche globale', () => {
  it('ignore accents et majuscules', () => {
    expect(normaliser('  Épicerie   FALL ')).toBe('epicerie fall');
    expect(correspond('Épicerie Fall', 'epicerie')).toBe(true);
  });
  it('ne trouve pas par lettres éparses', () => {
    expect(correspond('FAC-2026-00003 TEST E2E Ousmane Ba · 123 900 FCFA · En attente', 'Fatou')).toBe(false);
    expect(correspond('FAC-2026-00007 TEST E2E Fatou Sow · 95 000 FCFA', 'Fatou')).toBe(true);
  });
  it('exige chaque mot tapé', () => {
    expect(correspond('Fatou Sow 77 222 33 44', 'sow fatou')).toBe(true);
    expect(correspond('Fatou Sow', 'fatou diop')).toBe(false);
  });
  it('trouve un numéro partiel', () => {
    expect(correspond('FAC-2026-00042', '00042')).toBe(true);
    expect(correspond('FAC-2026-00042', '42')).toBe(true);
  });
  it('recherche vide : tout correspond', () => {
    expect(correspond('n’importe quoi', '   ')).toBe(true);
  });
});
