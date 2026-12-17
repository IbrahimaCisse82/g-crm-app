// Règles fiscales partagées entre l'application (Vite) et les Edge Functions (Deno).
// Aucune dépendance : ce fichier doit rester importable des deux côtés.

export type CountryCode = "SN" | "BF" | "CI" | "ML" | "BJ" | "TG" | "NE" | "GN" | "AUTRE";

export interface CountryRules {
  code: CountryCode;
  nom: string;
  /** Libellé de l'identifiant fiscal (NINEA au Sénégal, IFU au Burkina Faso…) */
  idFiscal: string;
  /** Texte de référence cité pour la retenue à la source */
  codeImpots: string;
  /** Pénalités de retard par défaut */
  penalitesDefaut: string;
}

const GENERIC_PENALITES =
  "En cas de retard de paiement, des pénalités de retard seront appliquées conformément à la réglementation en vigueur.";

export const COUNTRIES: Record<CountryCode, CountryRules> = {
  SN: {
    code: "SN", nom: "Sénégal", idFiscal: "NINEA",
    codeImpots: "Code général des impôts du Sénégal",
    penalitesDefaut: "En cas de retard de paiement, une pénalité égale à 1,5 fois le taux d'intérêt légal sera appliquée (article 446 du COCC).",
  },
  BF: { code: "BF", nom: "Burkina Faso", idFiscal: "IFU/NINEA", codeImpots: "Code général des impôts du Burkina Faso", penalitesDefaut: GENERIC_PENALITES },
  CI: { code: "CI", nom: "Côte d'Ivoire", idFiscal: "N° CC", codeImpots: "Code général des impôts de Côte d'Ivoire", penalitesDefaut: GENERIC_PENALITES },
  ML: { code: "ML", nom: "Mali", idFiscal: "NIF", codeImpots: "Code général des impôts du Mali", penalitesDefaut: GENERIC_PENALITES },
  BJ: { code: "BJ", nom: "Bénin", idFiscal: "IFU", codeImpots: "Code général des impôts du Bénin", penalitesDefaut: GENERIC_PENALITES },
  TG: { code: "TG", nom: "Togo", idFiscal: "NIF", codeImpots: "Code général des impôts du Togo", penalitesDefaut: GENERIC_PENALITES },
  NE: { code: "NE", nom: "Niger", idFiscal: "NIF", codeImpots: "Code général des impôts du Niger", penalitesDefaut: GENERIC_PENALITES },
  GN: { code: "GN", nom: "Guinée", idFiscal: "NIF", codeImpots: "Code général des impôts de Guinée", penalitesDefaut: GENERIC_PENALITES },
  AUTRE: { code: "AUTRE", nom: "Autre", idFiscal: "N° fiscal", codeImpots: "la législation fiscale en vigueur", penalitesDefaut: GENERIC_PENALITES },
};

const ADDRESS_HINTS: [RegExp, CountryCode][] = [
  [/burkina|ouagadoug|bobo[- ]?dioulasso/i, "BF"],
  [/s[ée]n[ée]gal|dakar|thi[èe]s|saint[- ]louis|ziguinchor/i, "SN"],
  [/c[ôo]te d.?ivoire|abidjan|yamoussoukro/i, "CI"],
  [/\bmali\b|bamako/i, "ML"],
  [/b[ée]nin|cotonou|porto[- ]novo/i, "BJ"],
  [/\btogo\b|lom[ée]/i, "TG"],
  [/\bniger\b|niamey/i, "NE"],
  [/guin[ée]e|conakry/i, "GN"],
];

/** Pays de l'entreprise : colonne `pays` si renseignée, sinon déduit de l'adresse, sinon Sénégal. */
export function resolveCountry(e?: { pays?: string | null; adresse?: string | null } | null): CountryRules {
  const p = (e?.pays || "").toUpperCase() as CountryCode;
  // 'SN' est aussi la valeur par défaut de la colonne : on vérifie l'adresse avant de s'y fier
  if (p && p in COUNTRIES && p !== "SN") return COUNTRIES[p];
  const adr = e?.adresse || "";
  for (const [re, code] of ADDRESS_HINTS) if (re.test(adr)) return COUNTRIES[code];
  return COUNTRIES[p in COUNTRIES ? p : "SN"];
}

/** Remplace une mention de pénalités propre au Sénégal quand l'entreprise est d'un autre pays. */
export function penalitesPourPays(texte: string | null | undefined, rules: CountryRules): string {
  if (!texte) return "";
  if (rules.code !== "SN" && /COCC|S[ée]n[ée]gal/i.test(texte)) return rules.penalitesDefaut;
  return texte;
}

/** Montant réellement dû par le client : net à payer (TTC − retenue à la source). */
export function montantDu(f: { montant_ttc: number; montant_retenue?: number | null; net_a_payer?: number | null }): number {
  // FCFA : pas de centimes, le montant dû est toujours arrondi à l'unité.
  if (typeof f.net_a_payer === "number" && Number.isFinite(f.net_a_payer)) return Math.round(f.net_a_payer);
  return Math.round((Number(f.montant_ttc) || 0) - (Number(f.montant_retenue) || 0));
}

// ── Montant en lettres (orthographe traditionnelle française)
const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
  "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function below100(n: number): string {
  if (n < 20) return UNITS[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) {
    const rest = 10 + u;
    return TENS[t] + (t === 7 && u === 1 ? " et " : "-") + UNITS[rest];
  }
  if (u === 0) return t === 8 ? "quatre-vingts" : TENS[t];
  if (u === 1 && t !== 8) return `${TENS[t]} et un`;
  return `${TENS[t]}-${UNITS[u]}`;
}

function below1000(n: number, final: boolean): string {
  const h = Math.floor(n / 100), r = n % 100;
  let s = "";
  if (h > 0) {
    s = h === 1 ? "cent" : `${UNITS[h]} cent`;
    if (h > 1 && r === 0 && final) s += "s";
  }
  if (r > 0) {
    let w = below100(r);
    // « quatre-vingts » perd son s devant mille
    if (!final && w === "quatre-vingts") w = "quatre-vingt";
    s = s ? `${s} ${w}` : w;
  }
  return s;
}

export function nombreEnLettres(value: number): string {
  let n = Math.round(Math.abs(Number(value) || 0));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const scales: [number, string, string][] = [
    [1_000_000_000, "milliard", "milliards"],
    [1_000_000, "million", "millions"],
  ];
  for (const [size, sing, plur] of scales) {
    const q = Math.floor(n / size);
    if (q > 0) {
      parts.push(`${below1000(q, true)} ${q > 1 ? plur : sing}`);
      n %= size;
    }
  }
  const th = Math.floor(n / 1000);
  if (th > 0) {
    parts.push(th === 1 ? "mille" : `${below1000(th, false)} mille`);
    n %= 1000;
  }
  if (n > 0) parts.push(below1000(n, true));
  return parts.join(" ");
}

const DEVISES: Record<string, string> = { FCFA: "francs CFA", XOF: "francs CFA", XAF: "francs CFA", EUR: "euros", USD: "dollars", GNF: "francs guinéens" };

/** « six cent soixante mille francs CFA » */
export function montantEnLettres(value: number, devise = "FCFA"): string {
  const label = DEVISES[devise.toUpperCase()] || devise;
  return `${nombreEnLettres(value)} ${label}`;
}
