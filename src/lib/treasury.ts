/**
 * Soldes de trésorerie à partir du journal.
 * Chaque écriture est affectée à UN seul compte :
 *  1. le compte indiqué sur l'écriture (« Caisse », « Banque », ou le numéro d'un compte Mobile Money) ;
 *  2. sinon, selon le mode de paiement : Espèce → Caisse, Virement/Chèque → Banque,
 *     Wave/Orange Money/Yas Money → Mobile Money de l'opérateur (« non rattaché » si aucun compte créé).
 * Comptes bancaires : un compte de type « banque » reçoit les écritures qui le désignent, et les virements
 * et chèques sans compte précisé quand il n'existe qu'un seul compte bancaire (sinon « Banque » non rattachée).
 * Avant ce module, les paiements Mobile Money sans compte créé étaient ignorés (Mobile Money = 0).
 */
export const MM_MODES = ['Wave', 'Orange Money', 'Yas Money'] as const;
const BANK_MODES = ['Virement', 'Chèque'];

export interface JournalLike {
  type: string | null;
  montant: number | null;
  mode_paiement: string | null;
  compte?: string | null;
}
export interface MMAccount {
  id: string;
  /** Opérateur Mobile Money, ou nom de la banque pour un compte bancaire */
  operateur: string;
  numero: string;
  titulaire?: string | null;
  solde: number;
  /** 'mobile_money' (défaut, comptes existants) ou 'banque' */
  type_compte?: string | null;
}

export const estBanque = (c: Pick<MMAccount, 'type_compte'>) => c.type_compte === 'banque';
/** Texte enregistré dans journal.compte pour désigner ce compte (reconnu ensuite par son numéro). */
export const libelleCompte = (c: Pick<MMAccount, 'operateur' | 'numero'>) => `${c.operateur} ${c.numero}`.trim();

/**
 * Comptes entre lesquels choisir pour un mode de paiement : les comptes bancaires pour un virement
 * ou un chèque, les comptes de l'opérateur pour un paiement Mobile Money. Aucun choix pour les espèces.
 */
export function comptesPourMode<A extends MMAccount>(comptes: A[], mode: string): A[] {
  if (BANK_MODES.includes(mode)) return comptes.filter(estBanque);
  if ((MM_MODES as readonly string[]).includes(mode)) return comptes.filter(c => !estBanque(c) && c.operateur === mode);
  return [];
}

export interface Treasury<A extends MMAccount = MMAccount> {
  caisse: { in: number; out: number; solde: number };
  /** Virements et chèques non rattachés à un compte bancaire créé */
  banque: { in: number; out: number; solde: number };
  /** Comptes bancaires créés */
  banques: { mm: A; in: number; out: number; sol: number }[];
  /** Total banque : comptes bancaires + non rattaché */
  banqueTotal: number;
  /** Comptes Mobile Money */
  comptes: { mm: A; in: number; out: number; sol: number; mIn: number; mOut: number }[];
  /** Encaissements/décaissements Mobile Money sans compte créé, par opérateur */
  nonRattaches: { operateur: string; in: number; out: number; sol: number }[];
  mobileMoney: number;
  total: number;
}

const sign = (j: JournalLike) => (j.type === 'Dépense' ? -1 : j.type === 'Recette' ? 1 : 0);

export function computeTreasury<A extends MMAccount>(journal: JournalLike[], comptes: A[]): Treasury<A> {
  const caisse = { in: 0, out: 0, solde: 0 };
  const banque = { in: 0, out: 0, solde: 0 };
  const acc = new Map(comptes.map(mm => [mm.id, { mm, in: 0, out: 0, sol: 0 }]));
  const banquesCreees = comptes.filter(estBanque);
  const mobiles = comptes.filter(c => !estBanque(c));
  // Une écriture « banque » sans compte précis : sur le compte bancaire s'il n'y en a qu'un
  const versBanque = (j: JournalLike) => {
    if (banquesCreees.length === 1) add(acc.get(banquesCreees[0].id)!, j); else add(banque, j);
  };
  const orphan = new Map<string, { operateur: string; in: number; out: number; sol: number }>();

  const add = (t: { in: number; out: number }, j: JournalLike) => {
    const m = Number(j.montant) || 0;
    if (sign(j) > 0) t.in += m; else if (sign(j) < 0) t.out += m;
  };

  for (const j of journal) {
    if (!sign(j)) continue;
    const compte = (j.compte || '').trim();
    const mode = j.mode_paiement || '';

    if (compte === 'Caisse') { add(caisse, j); continue; }
    if (compte === 'Banque') { versBanque(j); continue; }
    const byNumero = compte ? comptes.find(mm => mm.numero && compte.includes(mm.numero)) : undefined;
    if (byNumero) { add(acc.get(byNumero.id)!, j); continue; }

    if (mode === 'Espèce') { add(caisse, j); continue; }
    if (BANK_MODES.includes(mode)) { versBanque(j); continue; }
    if ((MM_MODES as readonly string[]).includes(mode)) {
      // Un seul compte de cet opérateur : on lui rattache l'écriture
      const ofOperator = mobiles.filter(mm => mm.operateur === mode);
      if (ofOperator.length === 1) { add(acc.get(ofOperator[0].id)!, j); continue; }
      const o = orphan.get(mode) || { operateur: mode, in: 0, out: 0, sol: 0 };
      add(o, j);
      orphan.set(mode, o);
      continue;
    }
    // Mode inconnu ou vide : caisse par défaut (comportement historique pour les dépenses saisies sans mode)
    add(caisse, j);
  }

  caisse.solde = caisse.in - caisse.out;
  banque.solde = banque.in - banque.out;
  const tous = [...acc.values()].map(a => ({ ...a, mIn: a.in, mOut: a.out, sol: (Number(a.mm.solde) || 0) + a.in - a.out }));
  const list = tous.filter(a => !estBanque(a.mm));
  const banques = tous.filter(a => estBanque(a.mm));
  const nonRattaches = [...orphan.values()].map(o => ({ ...o, sol: o.in - o.out }));
  const mobileMoney = list.reduce((s, a) => s + a.sol, 0) + nonRattaches.reduce((s, o) => s + o.sol, 0);
  const banqueTotal = banque.solde + banques.reduce((s, a) => s + a.sol, 0);

  return { caisse, banque, banques, banqueTotal, comptes: list, nonRattaches, mobileMoney, total: caisse.solde + banqueTotal + mobileMoney };
}
