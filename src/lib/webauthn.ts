import { supabase } from '@/integrations/supabase/client';
import { startRegistration, startAuthentication } from '@simplewebauthn/browser';
import { markBiometric } from '@/lib/lastAccount';
import { isNativeApp } from '@/lib/native';

/*
 * Application iPhone / iPad : Face ID (ou Touch ID) natif d'iOS, vérifié sur l'appareil.
 * La session reste celle ouverte par mot de passe ; Face ID ne fait que déverrouiller l'écran
 * de reconnexion, comme sur le site avec l'empreinte. Rien n'est envoyé au serveur.
 */
const NATIVE_KEY = (uid: string) => `gcrm_faceid_${uid}`;
async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}
async function nativeVerify(reason: string): Promise<void> {
  const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
  try {
    await NativeBiometric.verifyIdentity({ reason, title: 'G-CRM', useFallback: true });
  } catch (e) {
    // Même nom d'erreur que le navigateur : les écrans existants affichent « annulé »
    const err = new Error('Vérification annulée');
    err.name = 'NotAllowedError';
    throw Object.assign(err, { cause: e });
  }
}
/** Désactive Face ID sur cet appareil pour le compte connecté. */
export async function disableNativeBiometric(): Promise<void> {
  const uid = await currentUserId();
  if (uid) try { localStorage.removeItem(NATIVE_KEY(uid)); } catch { /* ignore */ }
  markBiometric(false);
}
/** Face ID activé sur cet appareil pour le compte connecté (application iPhone seulement). */
export async function nativeBiometricEnabled(): Promise<boolean> {
  const uid = await currentUserId();
  try { return !!uid && localStorage.getItem(NATIVE_KEY(uid)) === '1'; } catch { return false; }
}

const rpId = window.location.hostname;
const origin = window.location.origin;

const MESSAGES: Record<string, string> = {
  'Origine non autorisée': "Cette adresse de l'application n'est pas autorisée pour la biométrie. L'administrateur doit l'ajouter à WEBAUTHN_ALLOWED_ORIGINS.",
  'Challenge expiré ou introuvable': 'La demande a expiré. Réessayez.',
  'Vérification échouée': "La vérification de l'empreinte a échoué. Réessayez.",
  Unauthorized: 'Votre session a expiré. Reconnectez-vous.',
  'Aucune empreinte enregistrée': "Aucune empreinte n'est enregistrée pour ce compte : connectez-vous avec votre mot de passe puis activez-la dans « Entreprise & modules ».",
  'Compte inconnu sur cet appareil': 'Compte inconnu sur cet appareil : connectez-vous avec votre mot de passe.',
};

async function invoke<T = any>(fn: string, body: any): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    // Supabase ne donne que « Edge Function returned a non-2xx status code » : on lit la vraie raison
    let reason = '';
    try {
      const ctx = (error as { context?: Response }).context;
      const parsed = ctx ? await ctx.clone().json() : null;
      reason = parsed?.error || '';
    } catch { /* corps non JSON */ }
    if (reason) throw new Error(MESSAGES[reason] || reason);
    throw error;
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as T;
}

/** « Chrome sur Windows », « Safari sur iPhone »… plutôt que l'agent utilisateur brut */
export function friendlyDeviceLabel(ua: string = navigator.userAgent): string {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'appareil';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Electron\//.test(ua) ? 'Application de bureau'
    : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur';
  return `${br} sur ${os}`;
}

export async function registerBiometric(deviceLabel?: string): Promise<void> {
  if (isNativeApp()) {
    const uid = await currentUserId();
    if (!uid) throw new Error('Votre session a expiré. Reconnectez-vous.');
    await nativeVerify('Activer Face ID pour G-CRM');
    localStorage.setItem(NATIVE_KEY(uid), '1');
    markBiometric(true);
    return;
  }
  const { options } = await invoke<{ options: any }>('webauthn-register-begin', { rpId });
  const attResp = await startRegistration(options);
  await invoke('webauthn-register-finish', {
    response: attResp,
    rpId,
    origin,
    device_label: deviceLabel ?? friendlyDeviceLabel(),
  });
  markBiometric(true);
}

/**
 * Connexion par empreinte / Face ID depuis l'écran de reconnexion (aucune session ouverte).
 * Le serveur vérifie la signature de l'appareil puis renvoie un jeton à usage unique échangé contre une session.
 */
export async function loginWithBiometric(userId: string): Promise<void> {
  if (isNativeApp()) throw new Error('Connectez-vous avec votre mot de passe, puis activez Face ID.');
  const begin = await invoke<{ options: any }>('webauthn-login-begin', { user_id: userId, origin });
  const assertion = await startAuthentication(begin.options);
  const fin = await invoke<{ token_hash: string }>('webauthn-login-finish', { user_id: userId, response: assertion, origin });
  const { error } = await supabase.auth.verifyOtp({ token_hash: fin.token_hash, type: 'magiclink' });
  if (error) throw error;
}

export async function verifyBiometric(): Promise<boolean> {
  if (isNativeApp()) {
    if (!(await nativeBiometricEnabled())) throw new Error("Face ID n'est pas activé pour ce compte sur cet appareil.");
    await nativeVerify('Déverrouiller G-CRM');
    return true;
  }
  const begin = await invoke<{ options: any }>('webauthn-auth-begin', { rpId });
  const assertion = await startAuthentication(begin.options);
  await invoke('webauthn-auth-finish', { response: assertion, rpId, origin });
  return true;
}

export async function hasRegisteredBiometric(): Promise<boolean> {
  if (isNativeApp()) {
    const on = await nativeBiometricEnabled();
    markBiometric(on);
    return on;
  }
  const { count, error } = await supabase
    .from('webauthn_credentials')
    .select('id', { count: 'exact', head: true });
  if (error) return false;
  markBiometric((count ?? 0) > 0);
  return (count ?? 0) > 0;
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (isNativeApp()) {
    try {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
      return (await NativeBiometric.isAvailable({ useFallback: false })).isAvailable;
    } catch { return false; }
  }
  try {
    if (
      window.PublicKeyCredential &&
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
  } catch {
    /* ignore */
  }
  return false;
}
