import { supabase } from '@/integrations/supabase/client';
import { startRegistration, startAuthentication } from '@simplewebauthn/browser';
import { markBiometric } from '@/lib/lastAccount';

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
  const begin = await invoke<{ options: any }>('webauthn-login-begin', { user_id: userId, origin });
  const assertion = await startAuthentication(begin.options);
  const fin = await invoke<{ token_hash: string }>('webauthn-login-finish', { user_id: userId, response: assertion, origin });
  const { error } = await supabase.auth.verifyOtp({ token_hash: fin.token_hash, type: 'magiclink' });
  if (error) throw error;
}

export async function verifyBiometric(): Promise<boolean> {
  const begin = await invoke<{ options: any }>('webauthn-auth-begin', { rpId });
  const assertion = await startAuthentication(begin.options);
  await invoke('webauthn-auth-finish', { response: assertion, rpId, origin });
  return true;
}

export async function hasRegisteredBiometric(): Promise<boolean> {
  const { count, error } = await supabase
    .from('webauthn_credentials')
    .select('id', { count: 'exact', head: true });
  if (error) return false;
  markBiometric((count ?? 0) > 0);
  return (count ?? 0) > 0;
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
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
