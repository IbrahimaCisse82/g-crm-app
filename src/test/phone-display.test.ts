import { describe, it, expect } from 'vitest';
import { formatNational, phonePlaceholder } from '@/lib/phone';

describe('affichage du numéro national', () => {
  it('groupe selon le pays', () => {
    expect(formatNational('SN', '776303019')).toBe('77 630 30 19');
    expect(formatNational('FR', '0612345678')).toBe('6 12 34 56 78');
    expect(formatNational('CI', '0701020304')).toBe('07 01 02 03 04');
    expect(formatNational('SN', '')).toBe('');
  });
  it('exemple à la bonne longueur', () => {
    expect(phonePlaceholder('SN')).toBe('77 123 45 67');
    expect(phonePlaceholder('FR').replace(/\D/g, '')).toHaveLength(9);
    expect(phonePlaceholder('CI').replace(/\D/g, '')).toHaveLength(10);
    expect(phonePlaceholder('CI').startsWith('0')).toBe(true);
  });
});
