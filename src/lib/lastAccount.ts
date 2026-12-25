import { isNativeApp } from '@/lib/native';

/**
 * Dernier compte ouvert sur cet appareil (comme les applications mobiles) :
 * l'écran de reconnexion propose ce compte et, s'il est configuré, la connexion par empreinte / Face ID.
 * Aucun mot de passe ni jeton n'est conservé ici : seulement l'identifiant, l'e-mail et le nom affiché.
 */
const KEY = 'gcrm_last_account';

export interface LastAccount { id: string; email: string; name: string; biometric?: boolean }

export function getLastAccount(): LastAccount | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return v && typeof v.id === 'string' && typeof v.email === 'string' ? v : null;
  } catch { return null; }
}

export function setLastAccount(a: LastAccount) {
  try {
    const prev = getLastAccount();
    const biometric = a.biometric ?? (prev?.id === a.id ? prev.biometric : false);
    localStorage.setItem(KEY, JSON.stringify({ ...a, biometric }));
  } catch { /* stockage indisponible */ }
}

export function markBiometric(on: boolean) {
  const a = getLastAccount();
  if (a) setLastAccount({ ...a, biometric: on });
}

export function clearLastAccount() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Application installée sur l'écran d'accueil (PWA) */
export const isStandalone = () => {
  if (isNativeApp()) return true; // application App Store : pas de page d'accueil commerciale
  try { return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true; }
  catch { return false; }
};
