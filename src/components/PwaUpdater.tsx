import { useEffect } from 'react';
import { toast } from 'sonner';
import { registerSW } from 'virtual:pwa-register';
import { isNativeApp } from '@/lib/native';

const HEURE = 60 * 60 * 1000;

/** Une saisie est-elle en cours ? (fenêtre ouverte : facture, paiement…) On ne recharge pas sous les doigts de l'utilisateur. */
const saisieEnCours = () => !!document.querySelector('[role="dialog"], [role="alertdialog"]');

/**
 * Mise à jour automatique de l'application installée.
 * Sans cela, un téléphone peut garder une ancienne version pendant des semaines :
 * l'application reprend depuis l'arrière-plan sans jamais recharger son code.
 * - on vérifie les mises à jour au retour sur l'application et toutes les heures ;
 * - quand la nouvelle version a pris le relais, on recharge aussitôt si rien n'est en cours,
 *   sinon on propose « Mettre à jour » (et on recharge au prochain retour sur l'application).
 */
export default function PwaUpdater() {
  useEffect(() => {
    // Application iPhone : le code est embarqué dans l'application, mis à jour par l'App Store
    if (!('serviceWorker' in navigator) || isNativeApp()) return;
    // Première visite : la page n'avait pas encore de service worker, sa prise de contrôle n'est pas une mise à jour
    const avaitUneVersion = !!navigator.serviceWorker.controller;
    let reg: ServiceWorkerRegistration | undefined;
    let enAttente = false;
    let recharge = false;

    const recharger = () => {
      if (recharge) return;
      recharge = true;
      window.location.reload();
    };

    registerSW({
      immediate: true,
      onRegisteredSW(_url, r) { reg = r; },
    });

    // La nouvelle version vient de prendre le contrôle de la page
    const onControllerChange = () => {
      if (!avaitUneVersion) return;
      if (!saisieEnCours()) return recharger();
      enAttente = true;
      toast('Une nouvelle version de G-CRM est prête', {
        description: 'Terminez votre saisie, puis mettez à jour.',
        duration: Infinity,
        action: { label: 'Mettre à jour', onClick: recharger },
      });
    };
    // Une version était déjà active mais d'une autre génération que la page : rechargement au retour
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (enAttente && !saisieEnCours()) return recharger();
      reg?.update().catch(() => { /* hors ligne : on réessaiera */ });
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => { reg?.update().catch(() => {}); }, HEURE);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
