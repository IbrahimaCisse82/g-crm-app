import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { COUNTRIES, parsePhone, formatPhone, formatNational, phonePlaceholder } from '@/lib/phone';

/**
 * Téléphone avec choix du pays (drapeau + indicatif). La valeur rendue est au format
 * international « +225 07 08 09 10 11 » ; vide si aucun numéro.
 * Le champ numéro est placé en premier dans le code (ordre visuel inversé) pour que
 * les messages d'erreur visent le numéro et non la liste des pays.
 * Fermée, la liste n'affiche que le drapeau et l'indicatif (lisible sur téléphone) ;
 * ouverte, elle montre aussi le nom du pays.
 */
export default function PhoneInput({ value, onChange, defaultIso = 'SN', className = '', inputClassName = '' }: {
  value: string | null | undefined; onChange: (v: string) => void; defaultIso?: string; className?: string; inputClassName?: string;
}) {
  const parsed = parsePhone(value, defaultIso);
  const [iso, setIso] = useState(parsed.iso);
  const [national, setNational] = useState(() => formatNational(parsed.iso, parsed.national));

  // Valeur modifiée de l'extérieur (ouverture d'une autre fiche)
  useEffect(() => {
    const current = national.replace(/\D/g, '') ? formatPhone(iso, national) : '';
    if ((value || '') === current) return; // c'est notre propre saisie : on ne touche pas au champ
    const p = parsePhone(value, defaultIso); setIso(p.iso); setNational(formatNational(p.iso, p.national));
  }, [value, defaultIso]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = (i: string, n: string) => onChange(n.replace(/\D/g, '') ? formatPhone(i, n) : '');
  const base = 'bg-background border-[1.5px] border-border rounded-lg py-2.5 text-sm text-foreground outline-none font-sans';
  const country = COUNTRIES.find(c => c.iso === iso) ?? COUNTRIES[0];

  return (
    <div className={`flex gap-2 min-w-0 ${className}`} data-field>
      <input
        type="tel" inputMode="tel" autoComplete="tel-national"
        className={`${base} focus:border-primary px-3 order-2 flex-1 min-w-0 w-full ${inputClassName}`}
        value={national}
        placeholder={phonePlaceholder(iso)}
        onChange={e => { const v = e.target.value.replace(/[^\d\s.-]/g, ''); setNational(v); emit(iso, v); }}
        onBlur={() => setNational(formatNational(iso, national))}
      />
      <div className={`${base} relative order-1 shrink-0 flex items-center gap-1.5 pl-2.5 pr-2 focus-within:border-primary`}>
        <span aria-hidden className="text-base leading-none">{country.flag}</span>
        <span aria-hidden className="font-semibold tabular-nums">+{country.dial}</span>
        <ChevronDown aria-hidden className="w-3.5 h-3.5 text-muted-foreground" />
        <select
          aria-label={`Pays de l'indicatif : ${country.name}`}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          value={iso}
          onChange={e => { setIso(e.target.value); setNational(formatNational(e.target.value, national)); emit(e.target.value, national); }}
        >
          {COUNTRIES.map(c => <option key={c.iso} value={c.iso}>{c.flag} {c.name} (+{c.dial})</option>)}
        </select>
      </div>
    </div>
  );
}
