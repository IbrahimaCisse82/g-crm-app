import type { Section } from '@/types';

/** Modules activables. « ventes » est toujours actif (cœur de l'application). */
export type ModuleId = 'ventes' | 'depenses' | 'tresorerie' | 'achats' | 'relances' | 'stock' | 'rapports';

export interface ModuleDef {
  id: ModuleId;
  label: string;
  description: string;
  icon: string;
  required?: boolean;
  soon?: boolean;
}

export const MODULES: ModuleDef[] = [
  { id: 'ventes', icon: '🧾', label: 'Ventes', required: true, description: 'Clients, devis, factures, encaissements, reçus, avoirs, produits & services' },
  { id: 'depenses', icon: '💸', label: 'Dépenses', description: 'Saisie des dépenses par catégorie (loyer, salaires, transport…)' },
  { id: 'tresorerie', icon: '🏦', label: 'Trésorerie', description: 'Caisse, Mobile Money, banque et journal de toutes les écritures' },
  { id: 'achats', icon: '🚚', label: 'Fournisseurs & Achats', description: 'Fournisseurs, factures d’achat, échéances à payer' },
  { id: 'relances', icon: '🔔', label: 'Relances', description: 'Factures en retard et relances WhatsApp / SMS / e-mail' },
  { id: 'stock', icon: '📦', label: 'Stock', description: 'Quantités, mouvements, inventaire et alertes' },
  { id: 'rapports', icon: '📈', label: 'Rapports & TVA', description: 'TVA, BRS, chiffre d’affaires, export SYSCOHADA' },
];

export const ACTIVABLE: ModuleId[] = ['ventes', 'relances', 'depenses', 'achats', 'stock', 'tresorerie', 'rapports'];

/** Modules actifs : une liste absente (comptes existants) = tous actifs. « ventes » toujours inclus. */
export function activeModules(raw: string[] | null | undefined): Set<ModuleId> {
  if (!Array.isArray(raw)) return new Set(ACTIVABLE);
  const s = new Set<ModuleId>(raw.filter((m): m is ModuleId => (ACTIVABLE as string[]).includes(m)));
  s.add('ventes');
  return s;
}

/** Module dont dépend chaque écran (les écrans absents d'ici sont toujours accessibles). */
export const SECTION_MODULE: Partial<Record<Section, ModuleId>> = {
  depenses: 'depenses',
  relances: 'relances',
  fournisseurs: 'achats',
  achats: 'achats',
  stock: 'stock',
  rapports: 'rapports',
  journal: 'tresorerie',
  caisse: 'tresorerie',
};

export const isSectionEnabled = (section: Section, mods: Set<ModuleId>) => {
  const m = SECTION_MODULE[section];
  return !m || mods.has(m);
};
