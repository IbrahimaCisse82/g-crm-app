/** Règles de saisie partagées par les formulaires. */

export function isValidEmail(v: string | null | undefined): boolean {
  const s = (v ?? '').trim();
  if (!s) return true; // champ facultatif
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

/** Numéro de téléphone / Mobile Money : au moins 8 chiffres, espaces, +, tirets et points tolérés. */
export function isValidPhone(v: string | null | undefined): boolean {
  const s = (v ?? '').trim();
  if (!/^[+\d][\d\s.\-()]*$/.test(s)) return false;
  return s.replace(/\D/g, '').length >= 8;
}

/** Montant encore « avoirable » sur une facture : TTC moins les avoirs déjà émis. */
export function montantAvoirable(
  factureTTC: number,
  avoirsExistants: { montant_ttc: number | null }[],
): number {
  const deja = avoirsExistants.reduce((s, a) => s + (Number(a.montant_ttc) || 0), 0);
  return Math.max(0, Math.round(factureTTC - deja));
}

/** Date du jour (fuseau de l'utilisateur) au format AAAA-MM-JJ. */
export function todayISO(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const frDate = (iso: string) => iso.split('-').reverse().join('/');

/** Prix ou solde en FCFA : entier, zéro accepté (le franc CFA n'a pas de centimes). */
export function isWholeAmount(n: number): boolean {
  return Number.isFinite(n) && Number.isInteger(n) && n >= 0;
}

/** Message d'erreur pour une ligne d'article, ou null si elle est valable. */
export function lineError(l: { quantite?: number | null; prix_unitaire?: number | null }): string | null {
  const q = Number(l.quantite), p = Number(l.prix_unitaire);
  if (!Number.isFinite(q) || q <= 0) return 'La quantité doit être supérieure à 0';
  if (!isWholeAmount(p)) return 'Le prix doit être un montant entier en FCFA, sans centimes (ex. 25000)';
  return null;
}

/** Texte comparable : sans accents, sans espaces superflus, en minuscules. */
export const norm = (s: string | null | undefined) =>
  (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Montant en FCFA : entier, au moins 1. */
export function isWholeFcfa(n: number): boolean {
  return Number.isFinite(n) && Number.isInteger(n) && n >= 1;
}

/**
 * Contrôle d'une date de pièce : obligatoire, jamais dans le futur, et jamais antérieure
 * à une date plancher (dernière facture émise, date de la facture d'origine…).
 * Renvoie le message d'erreur, ou null si la date est valable.
 */
export function checkDocDate(
  date: string | null | undefined,
  label: string,
  opts: { notBefore?: string | null; notBeforeReason?: string; today?: string } = {},
): string | null {
  if (!date) return `${label} obligatoire`;
  const today = opts.today ?? todayISO();
  if (date > today) return `${label} ne peut pas être dans le futur`;
  if (opts.notBefore && date < opts.notBefore) {
    return `${label} ne peut pas être antérieure au ${frDate(opts.notBefore)}${opts.notBeforeReason ? ` (${opts.notBeforeReason})` : ''}`;
  }
  return null;
}

/** Plus grande date d'une liste (pour la chronologie des factures). */
export function maxDate(dates: (string | null | undefined)[]): string | null {
  return dates.filter(Boolean).sort().pop() ?? null;
}

export const MODES_MOBILE_MONEY = ['Wave', 'Orange Money', 'Yas Money', 'Free Money', 'Mobile Money'];

/** Disponible sur le support de paiement d'une dépense (caisse, banque ou Mobile Money). */
export function soldeDisponible(
  t: { caisse: { solde: number }; banque: { solde: number }; mobileMoney: number },
  mode: string,
): { solde: number; support: string } {
  if (mode === 'Espèce') return { solde: t.caisse.solde, support: 'la caisse' };
  if (mode === 'Virement' || mode === 'Chèque') return { solde: t.banque.solde, support: 'la banque' };
  return { solde: t.mobileMoney, support: 'Mobile Money' };
}

/** Deux numéros identiques une fois les espaces, points et tirets retirés. */
export const sameNumber = (a: string, b: string) => a.replace(/\D/g, '') === b.replace(/\D/g, '');
