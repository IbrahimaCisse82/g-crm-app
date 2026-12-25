import { Capacitor } from '@capacitor/core';

/**
 * Pont entre G-CRM et l'application iPhone / iPad (Capacitor).
 * Sur le site web, chaque fonction retombe sur le comportement du navigateur :
 * rien ne change pour les utilisateurs du site ni de l'application Android.
 */

/** Vrai seulement dans l'application installée depuis l'App Store. */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform();
export const isIosApp = (): boolean => Capacitor.getPlatform() === 'ios';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Nom de fichier sûr pour le système de fichiers iOS. */
const nomSur = (n: string) => n.replace(/[/\\:*?"<>|]/g, '-').slice(0, 120) || 'document';

/** Écrit le fichier dans le cache de l'application et renvoie son adresse locale. */
async function ecrireCache(blob: Blob, filename: string): Promise<string> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const res = await Filesystem.writeFile({
    path: `partages/${Date.now()}-${nomSur(filename)}`,
    data: await blobToBase64(blob),
    directory: Directory.Cache,
    recursive: true,
  });
  return res.uri;
}

/**
 * Feuille de partage iOS (WhatsApp, Mail, Fichiers, Imprimer…) avec le fichier joint.
 * Renvoie false si l'utilisateur annule.
 */
export async function partagerFichierNatif(blob: Blob, filename: string, opts: { title?: string; text?: string } = {}): Promise<boolean> {
  const { Share } = await import('@capacitor/share');
  const uri = await ecrireCache(blob, filename);
  try {
    await Share.share({ title: opts.title || filename, text: opts.text, files: [uri], dialogTitle: opts.title });
    return true;
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message || e))) return false;
    throw e;
  }
}

/**
 * Enregistre un fichier produit par l'application (PDF, CSV, ZIP).
 * Navigateur : téléchargement classique. iPhone : feuille de partage, où « Enregistrer dans Fichiers » est proposé.
 */
export async function enregistrerFichier(blob: Blob, filename: string): Promise<void> {
  if (isNativeApp()) {
    await partagerFichierNatif(blob, filename);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Petite vibration de confirmation (paiement enregistré, document envoyé). Sans effet sur le web. */
export async function vibrerSucces(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { Haptics, NotificationType } = await import('@capacitor/haptics');
    await Haptics.notification({ type: NotificationType.Success });
  } catch { /* appareil sans moteur haptique */ }
}

/** Réglages au lancement de l'application iPhone : barre d'état, écran de lancement. */
export async function initialiserAppNative(): Promise<void> {
  if (!isNativeApp()) return;
  document.documentElement.classList.add('app-native');
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    const sombre = () => document.documentElement.classList.contains('dark');
    const appliquer = () => StatusBar.setStyle({ style: sombre() ? Style.Dark : Style.Light }).catch(() => {});
    void appliquer();
    new MutationObserver(appliquer).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  } catch { /* ignore */ }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch { /* ignore */ }
}
