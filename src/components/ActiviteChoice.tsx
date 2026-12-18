import { ACTIVITES, type Activite } from '@/lib/activite';

/** « Que vendez-vous ? » : trois grands choix faciles à toucher. */
export default function ActiviteChoice({ value, onChange }: { value: Activite; onChange: (a: Activite) => void }) {
  return (
    <div role="radiogroup" aria-label="Que vendez-vous ?" className="grid grid-cols-3 gap-2">
      {ACTIVITES.map(a => {
        const on = value === a.id;
        return (
          <button key={a.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(a.id)}
            className={`min-h-[84px] rounded-xl border-[1.5px] p-2.5 text-left flex flex-col gap-1 transition-colors ${on ? 'border-primary bg-primary/10' : 'border-border bg-background hover:border-primary/40'}`}>
            <span aria-hidden className="text-lg leading-none">{a.icon}</span>
            <span className={`text-[13px] font-bold leading-tight ${on ? 'text-foreground' : 'text-muted-foreground'}`}>{a.label}</span>
            <span className="text-[10.5px] text-muted-foreground leading-snug">{a.hint}</span>
          </button>
        );
      })}
    </div>
  );
}
