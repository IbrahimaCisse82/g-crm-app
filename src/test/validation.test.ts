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
