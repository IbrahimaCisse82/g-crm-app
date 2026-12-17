import { HelpTip } from '@/components/ux/HelpTip';

/** Choix oui / non en deux gros boutons, lisibles et faciles à toucher sur téléphone. */
function YesNo({ value, onChange, yes, no, label }: { value: boolean; onChange: (v: boolean) => void; yes: string; no: string; label: string }) {
  const cls = (on: boolean) => `flex-1 min-h-11 rounded-lg border-[1.5px] px-3 py-2 text-sm font-semibold text-left transition-colors ${on ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-background text-muted-foreground hover:border-primary/40'}`;
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      <button type="button" role="radio" aria-checked={value} className={cls(value)} onClick={() => onChange(true)}>{yes}</button>
      <button type="button" role="radio" aria-checked={!value} className={cls(!value)} onClick={() => onChange(false)}>{no}</button>
    </div>
  );
}

/**
 * Options fiscales : facturer avec ou sans TVA, avec ou sans retenue BRS.
 * Ce qui est désactivé disparaît des formulaires, des PDF et des rapports.
 */
export default function FiscalChoices({ tva, brs, taux, onChange }: {
  tva: boolean; brs: boolean; taux: number;
  onChange: (v: { assujetti_tva?: boolean; brs_active?: boolean; tva?: number }) => void;
}) {
  const label = 'block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5';
  return (
    <div className="space-y-3.5">
      <div>
        <span className={label}>Vos factures comportent-elles la TVA ?</span>
        <YesNo label="TVA" value={tva} onChange={v => onChange({ assujetti_tva: v })} yes="Oui, avec TVA" no="Non, sans TVA" />
        {tva ? (
          <div className="mt-2 flex items-center gap-2">
            <label htmlFor="taux-tva" className="text-xs text-muted-foreground">Taux par défaut</label>
            <input id="taux-tva" type="number" inputMode="decimal" min={0} max={100}
              className="w-20 bg-background border-[1.5px] border-border rounded-lg py-2 px-2.5 text-sm text-foreground outline-none focus:border-primary"
              value={taux} onChange={e => onChange({ tva: Number(e.target.value) })} />
            <span className="text-sm text-muted-foreground">%</span>
          </div>
        ) : (
          <p className="mt-1.5 text-[11px] text-muted-foreground">Aucune TVA sur vos devis, factures et avoirs ; la mention « TVA non applicable » figure sur vos PDF.</p>
        )}
      </div>
      <div>
        <span className={`${label} inline-flex items-center gap-1`}>Vos clients appliquent-ils une retenue à la source (BRS) ? <HelpTip term="brs" /></span>
        <YesNo label="BRS" value={brs} onChange={v => onChange({ brs_active: v })} yes="Oui, parfois" no="Non, jamais" />
        {!brs && <p className="mt-1.5 text-[11px] text-muted-foreground">La retenue BRS n'apparaîtra nulle part dans l'application.</p>}
      </div>
    </div>
  );
}
