import { useMemo, useRef, useState } from 'react';
import { Search, Check, PackageOpen, Wrench } from 'lucide-react';

export interface CatalogItem { id: string; nom: string; prix: number; type?: string | null; unite?: string | null; suivi_stock?: boolean | null; stock_qte?: number | null }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Un seul champ pour l'article : on tape, le catalogue (produits, services, stock) se filtre ;
 * un toucher sur une suggestion remplit désignation et prix. On peut aussi saisir un article libre.
 */
export function ArticlePicker({ value, onChange, onPick, items, fmt, placeholder = 'Article ou prestation…', className = '' }: {
  value: string; onChange: (nom: string) => void; onPick: (item: CatalogItem) => void;
  items: CatalogItem[]; fmt: (n: number) => string; placeholder?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const listId = useRef(`art-${Math.random().toString(36).slice(2)}`).current;
  const exact = items.find(i => norm(i.nom) === norm(value || ''));
  const matches = useMemo(() => {
    const q = norm(value || '');
    const l = q && !exact ? items.filter(i => norm(i.nom).includes(q)) : items;
    return l.slice(0, 8);
  }, [items, value, exact]);

  const pick = (it: CatalogItem) => { onPick(it); setOpen(false); };

  return (
    <div className={`relative ${className}`}>
      <div className="relative">
        <Search aria-hidden className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <input
          aria-label="Désignation"
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          className="bg-background border-[1.5px] border-border rounded-lg py-2.5 pl-8 pr-8 text-sm text-foreground outline-none font-sans focus:border-primary w-full"
          placeholder={placeholder}
          value={value}
          onFocus={() => { setOpen(true); setHi(0); }}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={e => { onChange(e.target.value); setOpen(true); setHi(0); }}
          onKeyDown={e => {
            if (!open || !matches.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, matches.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); pick(matches[hi]); }
            else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
          }}
        />
        {exact && <Check aria-label="Article du catalogue" className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-success" />}
      </div>
      {open && matches.length > 0 && !exact && (
        <ul id={listId} role="listbox" className="absolute z-50 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-card shadow-lg py-1">
          {matches.map((it, i) => (
            <li key={it.id} role="option" aria-selected={i === hi}
              onMouseDown={e => { e.preventDefault(); pick(it); }}
              onMouseEnter={() => setHi(i)}
              className={`flex items-center gap-2.5 px-3 py-2.5 min-h-11 cursor-pointer ${i === hi ? 'bg-primary/10' : ''}`}>
              {it.type === 'Produit' ? <PackageOpen aria-hidden className="w-4 h-4 shrink-0 text-muted-foreground" /> : <Wrench aria-hidden className="w-4 h-4 shrink-0 text-muted-foreground" />}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground truncate">{it.nom}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {it.type === 'Produit' ? 'Produit' : 'Service'}{it.suivi_stock ? ` · ${Number(it.stock_qte || 0).toLocaleString('fr-FR')} ${it.unite || ''} en stock` : ''}
                </span>
              </span>
              <span className="text-sm font-bold text-foreground shrink-0 tabular-nums">{fmt(it.prix)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
