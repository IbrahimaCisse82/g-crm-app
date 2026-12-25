import { phoneError } from '@/lib/phone';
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
  t: { caisse: { solde: number }; banque: { solde: number }; banqueTotal?: number; mobileMoney: number },
  mode: string,
): { solde: number; support: string } {
  if (mode === 'Espèce') return { solde: t.caisse.solde, support: 'la caisse' };
  if (mode === 'Virement' || mode === 'Chèque') return { solde: t.banqueTotal ?? t.banque.solde, support: 'la banque' };
  return { solde: t.mobileMoney, support: 'Mobile Money' };
}

/** Disponible sur le compte choisi (« Banque numéro »), ou à défaut sur le support du mode de paiement. */
export function soldeDuCompte(
  t: { caisse: { solde: number }; banque: { solde: number }; banqueTotal?: number; mobileMoney: number;
       comptes?: { mm: { operateur: string; numero: string }; sol: number }[]; banques?: { mm: { operateur: string; numero: string }; sol: number }[] },
  mode: string,
  compte?: string,
): { solde: number; support: string } {
  if (compte) {
    const c = [...(t.banques ?? []), ...(t.comptes ?? [])].find(x => `${x.mm.operateur} ${x.mm.numero}`.trim() === compte);
    if (c) return { solde: c.sol, support: `le compte ${c.mm.operateur}` };
  }
  return soldeDisponible(t, mode);
}

/** Deux numéros identiques une fois les espaces, points et tirets retirés. */
/** Même numéro, avec ou sans indicatif pays (+221 77 123 45 67 = 77 123 45 67). */
export const sameNumber = (a: string, b: string) => {
  const da = a.replace(/\D/g, '').replace(/^00/, ''), db = b.replace(/\D/g, '').replace(/^00/, '');
  if (!da || !db) return false;
  if (da === db) return true;
  const k = Math.min(da.length, db.length, 9);
  return k >= 8 && da.slice(-k) === db.slice(-k);
};

/** Identifiant fiscal (NINEA, IFU…) : au moins 7 chiffres, lettres, chiffres, espaces, tirets ou barres. */
export function isValidIdFiscal(v: string | null | undefined): boolean {
  const s = (v || '').trim();
  if (!s) return true;
  return /^[0-9A-Za-z \-/.]+$/.test(s) && (s.match(/\d/g) || []).length >= 7;
}

/** RCCM (ex. SN-DKR-2020-B-12345) : lettres, chiffres, espaces, tirets, barres ou points, au moins 4 chiffres. */
export function isValidRccm(v: string | null | undefined): boolean {
  const s = (v || '').trim();
  if (!s) return true;
  return /^[0-9A-Za-z \-/.]+$/.test(s) && (s.match(/\d/g) || []).length >= 4;
}

export type CompanyField = 'nom' | 'telephone' | 'email' | 'ninea' | 'rccm' | 'tva' | 'devise';

/** Contrôle des informations de l'entreprise : renvoie le premier champ en erreur et son message. */
export function companyError(c: {
  nom?: string | null; telephone?: string | null; email?: string | null; ninea?: string | null;
  rccm?: string | null; tva?: number | string | null; devise?: string | null;
}, idLabel = 'NINEA', iso = 'SN'): { field: CompanyField; msg: string } | null {
  if (c.nom !== undefined && !(c.nom || '').trim()) return { field: 'nom', msg: "Indiquez le nom de l'entreprise" };
  if (c.telephone) { const pe = phoneError(c.telephone, iso); if (pe) return { field: 'telephone', msg: pe }; }
  if (c.email && !isValidEmail(c.email)) return { field: 'email', msg: 'Adresse e-mail invalide (ex. nom@domaine.com)' };
  if (c.devise !== undefined && !(c.devise || '').trim()) return { field: 'devise', msg: 'Indiquez la devise (ex. FCFA)' };
  if (!isValidIdFiscal(c.ninea)) return { field: 'ninea', msg: `${idLabel} invalide : au moins 7 chiffres (ex. 005689723 2V2)` };
  if (!isValidRccm(c.rccm)) return { field: 'rccm', msg: 'RCCM invalide (ex. SN-DKR-2020-B-12345)' };
  if (c.tva !== undefined && c.tva !== null && c.tva !== '') {
    const t = Number(c.tva);
    if (!Number.isFinite(t) || t < 0 || t > 100) return { field: 'tva', msg: 'Le taux de TVA doit être compris entre 0 et 100 %' };
  }
  return null;
}

/** Échéance par défaut déduite des conditions (« Paiement à 30 jours » → date + 30 j), sinon null. */
export function echeanceParDefaut(dateISO: string, conditions: string | null | undefined): string | null {
  const m = (conditions || '').match(/(\d{1,3})\s*jours?/i);
  if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const d = new Date(`${dateISO}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(m[1]));
  return d.toISOString().slice(0, 10);
}

/**
 * Stock insuffisant pour une facture ? Compare, pour chaque article suivi en stock (même nom),
 * la quantité facturée au stock disponible (en rendant les quantités de la version précédente si on modifie).
 */
export function stockShortage(
  lines: { nom: string; quantite: number }[],
  produits: { nom: string; suivi_stock?: boolean; stock_qte?: number; unite?: string | null }[],
  previous: { nom: string; quantite: number }[] | null = [],
): string | null {
  const need = new Map<string, number>();
  lines.forEach(l => need.set(norm(l.nom), (need.get(norm(l.nom)) || 0) + (Number(l.quantite) || 0)));
  (previous || []).forEach(l => need.set(norm(l.nom), (need.get(norm(l.nom)) || 0) - (Number(l.quantite) || 0)));
  for (const p of produits) {
    if (!p.suivi_stock) continue;
    const q = need.get(norm(p.nom)) || 0;
    const dispo = Number(p.stock_qte || 0);
    if (q > dispo) {
      const n = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
      return `Stock insuffisant pour « ${p.nom} » : ${n(q)} demandé(s), ${n(dispo)} ${p.unite || ''} disponible(s)`.replace(/\s+disponible/, ' disponible').trim();
    }
  }
  return null;
}
