import { describe, it, expect, beforeEach } from 'vitest';
import { getLastAccount, setLastAccount, markBiometric, clearLastAccount } from '@/lib/lastAccount';

describe('dernier compte ouvert sur l’appareil', () => {
  beforeEach(() => localStorage.clear());
  it('mémorise le compte sans mot de passe et garde le choix biométrique', () => {
    setLastAccount({ id: 'u1', email: 'a@b.sn', name: 'Ibrahima Cisse' });
    markBiometric(true);
    setLastAccount({ id: 'u1', email: 'a@b.sn', name: 'Ibrahima Cisse' });
    expect(getLastAccount()).toEqual({ id: 'u1', email: 'a@b.sn', name: 'Ibrahima Cisse', biometric: true });
    expect(JSON.stringify(localStorage)).not.toMatch(/password|token/i);
  });
  it('un autre compte repart sans biométrie, et « Utiliser un autre compte » efface', () => {
    setLastAccount({ id: 'u1', email: 'a@b.sn', name: '' }); markBiometric(true);
    setLastAccount({ id: 'u2', email: 'c@d.sn', name: '' });
    expect(getLastAccount()?.biometric).toBe(false);
    clearLastAccount();
    expect(getLastAccount()).toBeNull();
  });
});
