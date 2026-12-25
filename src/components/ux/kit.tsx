import type { ReactNode } from 'react';

/** Petits éléments d'interface communs aux modules (même apparence que les écrans existants). */
export const inputCls = 'bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full disabled:opacity-60';
export const labelCls = 'text-[11px] font-bold text-muted-foreground uppercase tracking-wider';
export const btnPrimary = 'gradient-primary text-primary-foreground border-none py-2 px-4 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all inline-flex items-center gap-1.5 disabled:opacity-60';
export const btnGhost = 'bg-card border-[1.5px] border-border text-muted-foreground py-2 px-4 rounded-lg text-xs font-bold hover:bg-background transition-all inline-flex items-center gap-1.5';
export const chip = (on: boolean) => `shrink-0 whitespace-nowrap border-[1.5px] rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition-all ${on ? 'bg-primary/10 text-primary border-primary' : 'bg-background border-border text-muted-foreground hover:bg-card'}`;

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <label className={labelCls}>{label}</label>
      {children}
    </div>
  );
}

export function Panel({ title, actions, children, subtitle }: { title: ReactNode; actions?: ReactNode; children: ReactNode; subtitle?: ReactNode }) {
  return (
    <section className="bg-card border border-border rounded-xl overflow-hidden shadow-card mb-4">
      <div className="px-4 py-3 border-b border-border flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <h3 className="font-extrabold text-sm text-foreground">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Kpi({ label, value, tone = 'default', hint }: { label: string; value: ReactNode; tone?: 'default' | 'success' | 'danger' | 'warning'; hint?: ReactNode }) {
  const color = tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-destructive' : tone === 'warning' ? 'text-accent' : 'text-foreground';
  // Un montant long (« 12 602 500 FCFA ») passe en plus petit plutôt que d'être coupé
  const long = typeof value === 'string' && value.length > 13;
  return (
    <div className="bg-card border border-border rounded-xl p-3 lg:p-4 shadow-card min-w-0">
      <div className={`font-black tabular-nums truncate ${long ? 'text-sm lg:text-base' : 'text-base lg:text-lg'} ${color}`} title={typeof value === 'string' ? value : undefined}>{value}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      {hint && <div className="text-[10.5px] text-muted-foreground mt-0.5">{hint}</div>}
    </div>
  );
}

export function Empty({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4 text-muted-foreground">
      <div className="mx-auto mb-2 opacity-40 flex justify-center">{icon}</div>
      <div className="text-sm">{text}</div>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export const Badge = ({ children, tone }: { children: ReactNode; tone: 'success' | 'warning' | 'danger' | 'muted' }) => {
  const cls = tone === 'success' ? 'bg-success/10 text-success' : tone === 'warning' ? 'bg-accent/15 text-accent' : tone === 'danger' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground';
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${cls}`}>{children}</span>;
};
