import { comptesPourMode, estBanque, libelleCompte, type MMAccount } from '@/lib/treasury';

/**
 * Compte de trésorerie concerné par un paiement.
 * Ne s'affiche que s'il faut choisir : plusieurs comptes bancaires pour un virement ou un chèque,
 * ou plusieurs comptes du même opérateur pour un paiement Mobile Money.
 */
export function CompteChoix({ comptes, mode, value, onChange, id = 'compte-paiement' }: {
  comptes: MMAccount[];
  mode: string;
  value: string;
  onChange: (v: string) => void;
  id?: string;
}) {
  const choix = comptesPourMode(comptes, mode);
  if (choix.length < 2) return null;
  const banque = estBanque(choix[0]);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
        {banque ? 'Compte bancaire *' : `Compte ${mode} *`}
      </label>
      <select id={id} aria-label={banque ? 'Compte bancaire' : `Compte ${mode}`} value={value} onChange={e => onChange(e.target.value)}
        className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full">
        <option value="">— Choisissez le compte —</option>
        {choix.map(c => (
          <option key={c.id} value={libelleCompte(c)}>{c.operateur} · {c.numero}{c.titulaire ? ` (${c.titulaire})` : ''}</option>
        ))}
      </select>
    </div>
  );
}

/**
 * Compte à enregistrer pour un paiement : celui choisi s'il fallait choisir, le seul compte possible sinon,
 * rien pour les espèces. Renvoie `manquant` si un choix est nécessaire mais n'a pas été fait.
 */
export function compteDuPaiement(comptes: MMAccount[], mode: string, choisi: string): { compte?: string; manquant: boolean } {
  const choix = comptesPourMode(comptes, mode);
  if (choix.length === 0) return { manquant: false };
  if (choix.length === 1) return { compte: libelleCompte(choix[0]), manquant: false };
  return choisi ? { compte: choisi, manquant: false } : { manquant: true };
}
