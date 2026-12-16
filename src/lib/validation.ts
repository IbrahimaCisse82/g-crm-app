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
