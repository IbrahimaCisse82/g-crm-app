import { Check, Lock } from 'lucide-react';
import { MODULES, type ModuleId } from '@/lib/modules';

/** Choix des modules : chaque carte s'active / se désactive ; « Ventes » est toujours actif. */
export default function ModulesPicker({ value, onChange, disabled }: { value: Set<ModuleId>; onChange: (next: Set<ModuleId>) => void; disabled?: boolean }) {
  const toggle = (id: ModuleId) => {
    const next = new Set(value);
    if (next.has(id)) next.delete(id); else next.add(id);
    next.add('ventes');
    onChange(next);
  };

  return (
    <div className="grid gap-2" role="group" aria-label="Modules de l'application">
      {MODULES.map(m => {
        const on = m.required || (!m.soon && value.has(m.id as ModuleId));
        const locked = m.required || m.soon || disabled;
        return (
          <button
            key={m.id}
            type="button"
            role="switch"
            aria-checked={on}
            aria-disabled={locked}
            disabled={locked}
            onClick={() => toggle(m.id as ModuleId)}
            className={`w-full text-left flex items-start gap-3 rounded-xl border-[1.5px] p-3 transition-all
              ${on ? 'border-primary bg-primary/5' : 'border-border bg-background'}
              ${m.soon ? 'opacity-60' : ''} ${!locked ? 'hover:border-primary cursor-pointer' : 'cursor-default'}`}
          >
            <span className="text-xl leading-none mt-0.5 shrink-0" aria-hidden>{m.icon}</span>
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-foreground">{m.label}</span>
                {m.required && <span className="text-[10px] font-bold uppercase tracking-wide text-primary bg-primary/10 rounded px-1.5 py-0.5">Inclus</span>}
                {m.soon && <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground bg-muted rounded px-1.5 py-0.5">Bientôt</span>}
              </span>
              <span className="block text-xs text-muted-foreground mt-0.5 leading-snug">{m.description}</span>
            </span>
            <span className={`mt-0.5 h-6 w-6 shrink-0 rounded-full border-2 flex items-center justify-center ${on ? 'bg-primary border-primary text-primary-foreground' : 'border-border text-transparent'}`} aria-hidden>
              {m.required ? <Lock className="h-3 w-3" /> : <Check className="h-3.5 w-3.5" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
