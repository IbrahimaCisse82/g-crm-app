import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export interface RowAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  destructive?: boolean;
  /** Action principale : affichée en bouton avec son libellé (une seule recommandée). */
  primary?: boolean;
  hidden?: boolean;
}

/**
 * Actions d'une ligne / carte : l'action principale en bouton libellé,
 * les autres dans un menu « ⋯ » où chaque action porte un nom explicite.
 */
export function RowActions({ actions, subject, compact = false }: { actions: RowAction[]; subject: string; compact?: boolean }) {
  const visible = actions.filter(a => !a.hidden);
  const primary = visible.filter(a => a.primary);
  const others = visible.filter(a => !a.primary);
  const normal = others.filter(a => !a.destructive);
  const danger = others.filter(a => a.destructive);
  return (
    <div className="flex items-center gap-1.5 justify-end">
      {primary.map(a => (
        <button
          key={a.label}
          type="button"
          onClick={a.onClick}
          className={`inline-flex items-center gap-1.5 rounded-lg font-bold transition-all ${compact ? 'h-8 px-2.5 text-xs' : 'h-10 px-3.5 text-sm'} gradient-primary text-primary-foreground shadow-primary hover:-translate-y-px`}
        >
          <a.icon className="h-4 w-4" /> {a.label}
        </button>
      ))}
      {others.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Autres actions pour ${subject}`}
              title="Autres actions"
              className={`inline-flex items-center justify-center rounded-lg border-[1.5px] border-border bg-background text-muted-foreground hover:border-primary hover:text-primary transition-all ${compact ? 'h-8 w-8' : 'h-10 w-10'}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[200px]">
            {normal.map(a => (
              <DropdownMenuItem key={a.label} onSelect={a.onClick} className="gap-2.5 py-2.5 text-sm cursor-pointer">
                <a.icon className="h-4 w-4 text-muted-foreground" /> {a.label}
              </DropdownMenuItem>
            ))}
            {danger.length > 0 && normal.length > 0 && <DropdownMenuSeparator />}
            {danger.map(a => (
              <DropdownMenuItem key={a.label} onSelect={a.onClick} className="gap-2.5 py-2.5 text-sm cursor-pointer text-destructive focus:text-destructive">
                <a.icon className="h-4 w-4" /> {a.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
