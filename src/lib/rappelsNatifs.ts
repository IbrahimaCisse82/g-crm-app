import { useEffect, useRef } from 'react';
import type { Tables } from '@/integrations/supabase/types';
import { montantDu } from '@/lib/fiscal';
import { isNativeApp } from '@/lib/native';

type Facture = Tables<'factures'>;

/**
 * Rappels d'échéance de l'application iPhone : notifications programmées sur l'appareil,
 * sans serveur. Pour chaque facture non soldée :
 *  - le jour de l'échéance à 9 h : « Échéance aujourd'hui » ;
 *  - 7 jours après l'échéance à 9 h, si elle n'est toujours pas réglée : « En retard de 7 jours ».
 * Les rappels sont reprogrammés à chaque changement des factures (paiement, annulation…).
 */

export interface Rappel {
  id: number;
  at: Date;
  title: string;
  body: string;
}

export const HEURE_RAPPEL = 9;
/** iOS garde au plus 64 notifications en attente par application. */
export const MAX_RAPPELS = 60;

/** Identifiant entier stable (iOS exige un entier 32 bits) dérivé de la facture et du type de rappel. */
export function idRappel(factureId: string, type: 'jour' | 'retard'): number {
  let h = type === 'jour' ? 7 : 13;
  for (const c of factureId) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 2_000_000_000 + 1;
}

function aNeufHeures(iso: string, decalageJours = 0): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d + decalageJours, HEURE_RAPPEL, 0, 0, 0);
}

export function planifierRappels(
  factures: Facture[],
  cliName: (id: string | null) => string,
  fmt: (n: number) => string,
  maintenant: Date = new Date(),
): Rappel[] {
  const rappels: Rappel[] = [];
  for (const f of factures) {
    if (f.statut === 'Annulée' || f.statut === 'Payée' || !f.date_echeance) continue;
    const reste = Math.round(montantDu(f) - (f.montant_regle || 0));
    if (reste <= 0) continue;
    const client = cliName(f.client_id);
    const jour = aNeufHeures(f.date_echeance);
    if (jour > maintenant) {
      rappels.push({
        id: idRappel(f.id, 'jour'),
        at: jour,
        title: "Échéance aujourd'hui",
        body: `Facture ${f.numero} · ${client} · reste ${fmt(reste)}`,
      });
    }
    const retard = aNeufHeures(f.date_echeance, 7);
    if (retard > maintenant) {
      rappels.push({
        id: idRappel(f.id, 'retard'),
        at: retard,
        title: 'Facture en retard de 7 jours',
        body: `Facture ${f.numero} · ${client} · reste ${fmt(reste)}. Envoyez une relance depuis G-CRM.`,
      });
    }
  }
  return rappels.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_RAPPELS);
}

/** Programme les rappels sur l'iPhone. Demande l'autorisation une fois, quand une facture a une échéance à venir. */
export function useRappelsNatifs(
  factures: Facture[],
  pret: boolean,
  cliName: (id: string | null) => string,
  fmt: (n: number) => string,
  ouvrir: (chemin: string) => void,
) {
  const ouvrirRef = useRef(ouvrir);
  ouvrirRef.current = ouvrir;

  // Toucher une notification ouvre l'écran des relances
  useEffect(() => {
    if (!isNativeApp()) return;
    let retirer: (() => void) | undefined;
    void import('@capacitor/local-notifications').then(async ({ LocalNotifications }) => {
      const h = await LocalNotifications.addListener('localNotificationActionPerformed', () => ouvrirRef.current('/relances'));
      retirer = () => void h.remove();
    });
    return () => retirer?.();
  }, []);

  const signature = pret ? factures.map(f => `${f.id}:${f.statut}:${f.montant_regle}:${f.date_echeance}`).join('|') : '';

  useEffect(() => {
    if (!isNativeApp() || !pret) return;
    const plan = planifierRappels(factures, cliName, fmt);
    void (async () => {
      try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        let perm = (await LocalNotifications.checkPermissions()).display;
        if (perm === 'prompt' || perm === 'prompt-with-rationale') {
          if (plan.length === 0) return;
          perm = (await LocalNotifications.requestPermissions()).display;
        }
        if (perm !== 'granted') return;
        const enAttente = await LocalNotifications.getPending();
        if (enAttente.notifications.length) {
          await LocalNotifications.cancel({ notifications: enAttente.notifications.map(n => ({ id: n.id })) });
        }
        if (plan.length) {
          await LocalNotifications.schedule({
            notifications: plan.map(r => ({ id: r.id, title: r.title, body: r.body, schedule: { at: r.at, allowWhileIdle: true }, extra: { url: '/relances' } })),
          });
        }
      } catch { /* notifications indisponibles : l'application fonctionne sans */ }
    })();
    // La signature résume ce qui compte dans les factures
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, pret]);
}
