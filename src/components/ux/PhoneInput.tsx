import { useEffect, useState } from 'react';
import { COUNTRIES, parsePhone, formatPhone } from '@/lib/phone';

/**
 * Téléphone avec choix du pays (drapeau + indicatif). La valeur rendue est au format
 * international « +225 07 08 09 10 11 » ; vide si aucun numéro.
 * Le champ numéro est placé en premier dans le code (ordre visuel inversé) pour que
 * les messages d'erreur visent le numéro et non la liste des pays.
 */
export default function PhoneInput({ value, onChange, defaultIso = 'SN', className = '', inputClassName = '' }: {
  value: string | null | undefined; onChange: (v: string) => void; defaultIso?: string; className?: string; inputClassName?: string;
}) {
  const parsed = parsePhone(value, defaultIso);
  const [iso, setIso] = useState(parsed.iso);
  const [national, setNational] = useState(parsed.national);

  // Valeur modifiée de l'extérieur (ouverture d'une autre fiche)
  useEffect(() => {
    const current = national.replace(/\D/g, '') ? formatPhone(iso, national) : '';
    if ((value || '') === current) return; // c'est notre propre saisie : on ne touche pas au champ
    const p = parsePhone(value, defaultIso); setIso(p.iso); setNational(p.national);
  }, [value, defaultIso]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = (i: string, n: string) => onChange(n.replace(/\D/g, '') ? formatPhone(i, n) : '');
  const base = 'bg-background border-[1.5px] border-border rounded-lg py-2.5 text-sm text-foreground outline-none font-sans focus:border-primary';

  return (
    <div className={`flex gap-2 min-w-0 ${className}`} data-field>
      <input
        type="tel" inputMode="tel" autoComplete="tel"
        className={`${base} px-3 order-2 flex-1 min-w-0 w-full ${inputClassName}`}
        value={national}
        placeholder="77 123 45 67"
        onChange={e => { const v = e.target.value.replace(/[^\d\s.-]/g, ''); setNational(v); emit(iso, v); }}
      />
      <select
        aria-label="Pays de l'indicatif"
        className={`${base} px-2 order-1 shrink-0 w-[108px]`}
        value={iso}
        onChange={e => { setIso(e.target.value); emit(e.target.value, national); }}
      >
        {COUNTRIES.map(c => <option key={c.iso} value={c.iso}>{c.flag} +{c.dial} {c.name}</option>)}
      </select>
    </div>
  );
}
