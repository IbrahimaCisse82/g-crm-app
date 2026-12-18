/**
 * Ce que vend l'entreprise : des produits, des services ou les deux.
 * Choisi à l'accueil (et modifiable dans « Entreprise & modules ») ; affine l'environnement :
 * libellés du catalogue, type d'article par défaut, modules proposés.
 * Absence de réglage (anciens comptes) = les deux.
 */
export type Activite = 'produits' | 'services' | 'mixte';

export function activiteOf(e: { activite?: string | null } | null | undefined): Activite {
  const v = e?.activite;
  return v === 'produits' || v === 'services' ? v : 'mixte';
}

export const ACTIVITES: { id: Activite; label: string; hint: string; icon: string }[] = [
  { id: 'produits', icon: '📦', label: 'Des produits', hint: 'Marchandises, stock, achats fournisseurs' },
  { id: 'services', icon: '🛠️', label: 'Des services', hint: 'Prestations, conseil, main-d’œuvre' },
  { id: 'mixte', icon: '🔀', label: 'Les deux', hint: 'Produits et prestations' },
];

/** Libellé du catalogue dans le menu et les titres. */
export const catalogueLabel = (a: Activite) => (a === 'produits' ? 'Produits' : a === 'services' ? 'Services' : 'Produits & Services');

/** Type d'un nouvel article et unité proposée. */
export const typeParDefaut = (a: Activite): 'Produit' | 'Service' => (a === 'produits' ? 'Produit' : 'Service');
export const uniteParDefaut = (a: Activite) => (a === 'produits' ? 'pièce' : 'forfait');

/** Modules proposés à l'accueil selon l'activité (le stock n'a pas de sens pour des services seuls). */
export function modulesPourActivite(a: Activite, current: Set<string>): Set<string> {
  const next = new Set(current);
  if (a === 'services') next.delete('stock'); else next.add('stock');
  if (a !== 'services') next.add('achats');
  return next;
}
