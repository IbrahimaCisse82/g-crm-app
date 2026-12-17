/**
 * Numéros de téléphone internationaux.
 * Format enregistré : « +221 77 630 30 19 » (indicatif + numéro national groupé).
 * Un numéro ancien saisi sans indicatif est rattaché au pays de l'entreprise.
 */
export interface Country { iso: string; name: string; dial: string; flag: string; lens: number[]; keepZero?: boolean }

export const COUNTRIES: Country[] = [
  { iso: 'SN', name: 'Sénégal', dial: '221', flag: '🇸🇳', lens: [9] },
  { iso: 'CI', name: "Côte d'Ivoire", dial: '225', flag: '🇨🇮', lens: [10], keepZero: true },
  { iso: 'ML', name: 'Mali', dial: '223', flag: '🇲🇱', lens: [8] },
  { iso: 'BF', name: 'Burkina Faso', dial: '226', flag: '🇧🇫', lens: [8] },
  { iso: 'GN', name: 'Guinée', dial: '224', flag: '🇬🇳', lens: [9] },
  { iso: 'GW', name: 'Guinée-Bissau', dial: '245', flag: '🇬🇼', lens: [7, 9] },
  { iso: 'GM', name: 'Gambie', dial: '220', flag: '🇬🇲', lens: [7] },
  { iso: 'MR', name: 'Mauritanie', dial: '222', flag: '🇲🇷', lens: [8] },
  { iso: 'NE', name: 'Niger', dial: '227', flag: '🇳🇪', lens: [8] },
  { iso: 'TG', name: 'Togo', dial: '228', flag: '🇹🇬', lens: [8] },
  { iso: 'BJ', name: 'Bénin', dial: '229', flag: '🇧🇯', lens: [8, 10], keepZero: true },
  { iso: 'CV', name: 'Cap-Vert', dial: '238', flag: '🇨🇻', lens: [7] },
  { iso: 'GH', name: 'Ghana', dial: '233', flag: '🇬🇭', lens: [9] },
  { iso: 'NG', name: 'Nigeria', dial: '234', flag: '🇳🇬', lens: [10] },
  { iso: 'CM', name: 'Cameroun', dial: '237', flag: '🇨🇲', lens: [9] },
  { iso: 'GA', name: 'Gabon', dial: '241', flag: '🇬🇦', lens: [7, 8] },
  { iso: 'CG', name: 'Congo', dial: '242', flag: '🇨🇬', lens: [9] },
  { iso: 'CD', name: 'RD Congo', dial: '243', flag: '🇨🇩', lens: [9] },
  { iso: 'TD', name: 'Tchad', dial: '235', flag: '🇹🇩', lens: [8] },
  { iso: 'CF', name: 'Centrafrique', dial: '236', flag: '🇨🇫', lens: [8] },
  { iso: 'MA', name: 'Maroc', dial: '212', flag: '🇲🇦', lens: [9] },
  { iso: 'DZ', name: 'Algérie', dial: '213', flag: '🇩🇿', lens: [9] },
  { iso: 'TN', name: 'Tunisie', dial: '216', flag: '🇹🇳', lens: [8] },
  { iso: 'EG', name: 'Égypte', dial: '20', flag: '🇪🇬', lens: [10] },
  { iso: 'FR', name: 'France', dial: '33', flag: '🇫🇷', lens: [9] },
  { iso: 'BE', name: 'Belgique', dial: '32', flag: '🇧🇪', lens: [8, 9] },
  { iso: 'CH', name: 'Suisse', dial: '41', flag: '🇨🇭', lens: [9] },
  { iso: 'ES', name: 'Espagne', dial: '34', flag: '🇪🇸', lens: [9] },
  { iso: 'IT', name: 'Italie', dial: '39', flag: '🇮🇹', lens: [9, 10] },
  { iso: 'DE', name: 'Allemagne', dial: '49', flag: '🇩🇪', lens: [10, 11] },
  { iso: 'GB', name: 'Royaume-Uni', dial: '44', flag: '🇬🇧', lens: [10] },
  { iso: 'US', name: 'États-Unis / Canada', dial: '1', flag: '🇺🇸', lens: [10] },
  { iso: 'AE', name: 'Émirats arabes unis', dial: '971', flag: '🇦🇪', lens: [9] },
  { iso: 'SA', name: 'Arabie saoudite', dial: '966', flag: '🇸🇦', lens: [9] },
  { iso: 'TR', name: 'Turquie', dial: '90', flag: '🇹🇷', lens: [10] },
  { iso: 'CN', name: 'Chine', dial: '86', flag: '🇨🇳', lens: [11] },
  { iso: 'IN', name: 'Inde', dial: '91', flag: '🇮🇳', lens: [10] },
];

const byIso = (iso: string) => COUNTRIES.find(c => c.iso === iso);
/** Pays par défaut : celui de l'entreprise (Sénégal si inconnu). */
export const defaultCountry = (pays?: string | null) => (pays && byIso(pays) ? pays : 'SN');

/** Sépare un numéro enregistré en pays + numéro national (sans indicatif). */
export function parsePhone(value: string | null | undefined, fallbackIso = 'SN'): { iso: string; national: string } {
  const raw = (value || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return { iso: fallbackIso, national: '' };
  const intl = raw.startsWith('+') ? digits : raw.startsWith('00') ? digits.slice(2) : null;
  const fb = byIso(fallbackIso);
  // Sans « + » : indicatif du pays de l'entreprise déjà présent (ex. 221776303019) ou numéro local
  const candidate = intl ?? (fb && digits.startsWith(fb.dial) && fb.lens.includes(digits.length - fb.dial.length) ? digits : null);
  if (candidate) {
    const c = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find(k => candidate.startsWith(k.dial));
    if (c) return { iso: c.iso, national: candidate.slice(c.dial.length) };
  }
  return { iso: fallbackIso, national: digits };
}

/** Numéro national sans le 0 de tête (sauf pays où il fait partie du numéro). */
const cleanNational = (iso: string, national: string) => {
  const d = national.replace(/\D/g, '');
  return byIso(iso)?.keepZero ? d : d.replace(/^0(?=\d)/, '');
};

// Groupement usuel : Sénégal 77 630 30 19 ; ailleurs paires, avec un premier chiffre seul si la longueur est impaire (France 6 12 34 56 78)
const group = (iso: string, d: string) =>
  iso === 'SN' && d.length === 9 ? `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7)}`
  : d.length % 2 === 0 ? d.replace(/(\d{2})(?=\d)/g, '$1 ')
  : `${d.slice(0, 1)} ${d.slice(1).replace(/(\d{2})(?=\d)/g, '$1 ')}`;

/** Numéro national groupé pour l'affichage dans le champ (« 77 630 30 19 », « 6 12 34 56 78 »). */
export function formatNational(iso: string, national: string): string {
  const d = cleanNational(iso, national);
  return d ? group(iso, d) : '';
}

/** Exemple de numéro pour le pays, à la bonne longueur. */
export function phonePlaceholder(iso: string): string {
  if (iso === 'SN') return '77 123 45 67';
  const c = byIso(iso); const len = c?.lens[0] ?? 9;
  const sample = (c?.keepZero ? '0' : '') + '612345678901';
  return group(iso, sample.slice(0, len));
}

/** Format enregistré : « +221 77 630 30 19 » ; chaîne vide si pas de numéro. */
export function formatPhone(iso: string, national: string): string {
  const c = byIso(iso); const d = cleanNational(iso, national);
  return c && d ? `+${c.dial} ${group(iso, d)}` : '';
}

/** Message d'erreur si le numéro ne correspond pas à la longueur attendue pour le pays, sinon null. */
export function phoneError(value: string | null | undefined, fallbackIso = 'SN'): string | null {
  if (!value || !value.trim()) return null;
  const { iso, national } = parsePhone(value, fallbackIso);
  const c = byIso(iso); const d = cleanNational(iso, national);
  if (!c) return 'Pays inconnu pour ce numéro';
  if (!c.lens.includes(d.length)) return `Numéro invalide pour ${c.name} : ${c.lens.join(' ou ')} chiffres attendus après +${c.dial}`;
  return null;
}

/** Chiffres internationaux (pour WhatsApp / SMS / comparaison), ex. 221776303019. */
export function e164Digits(value: string | null | undefined, fallbackIso = 'SN'): string | null {
  const { iso, national } = parsePhone(value, fallbackIso);
  const c = byIso(iso); const d = cleanNational(iso, national);
  return c && d.length >= 6 ? c.dial + d : null;
}
