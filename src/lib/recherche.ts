/** Texte comparable : minuscules, sans accents, espaces normalisés. */
export const normaliser = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Recherche « comme on l'attend » : chaque mot tapé doit apparaître tel quel dans le texte
 * (sans tenir compte des accents ni des majuscules). Pas de correspondance par lettres éparses :
 * « Fatou » ne doit pas trouver « Factures … TEST … Ousmane ».
 */
export function correspond(texte: string, recherche: string): boolean {
  const mots = normaliser(recherche).split(' ').filter(Boolean);
  if (!mots.length) return true;
  const t = normaliser(texte);
  return mots.every(m => t.includes(m));
}
