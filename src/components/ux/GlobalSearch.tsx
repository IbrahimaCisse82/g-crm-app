import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, FileText, ClipboardList, Users, Receipt, Undo2, Package } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { useApp } from '@/context/AppContext';
import { correspond } from '@/lib/recherche';

const MAX_PAR_GROUPE = 50;

/**
 * Recherche globale (Ctrl/⌘ + K ou bouton loupe) : clients, factures, devis, reçus, avoirs, produits.
 * Choisir un résultat ouvre la page correspondante, déjà filtrée sur cet élément.
 */
export function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const { clients, factures, devis, recus, avoirs, produits, cliName, fmt } = useApp();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(o => !o); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (path: string, cible: string) => { setOpen(false); setQ(''); navigate(`${path}?q=${encodeURIComponent(cible)}`); };

  const groups = useMemo(() => [
    { title: 'Clients', icon: Users, path: '/clients', items: clients.data.map(c => ({ id: c.id, q: `${c.prenom} ${c.nom}`.trim(), label: `${c.prenom} ${c.nom}`.trim() || '—', hint: c.entreprise || c.telephone || '' })) },
    { title: 'Factures', icon: FileText, path: '/factures', items: factures.data.map(f => ({ id: f.id, q: f.numero, label: f.numero, hint: `${cliName(f.client_id)} · ${fmt(f.montant_ttc)} · ${f.statut}` })) },
    { title: 'Devis', icon: ClipboardList, path: '/devis', items: devis.data.map(d => ({ id: d.id, q: d.numero, label: d.numero, hint: `${cliName(d.client_id)} · ${fmt(d.montant_ttc)}` })) },
    { title: 'Reçus', icon: Receipt, path: '/recus', items: recus.data.map(r => ({ id: r.id, q: r.numero, label: r.numero, hint: `${cliName(r.client_id)} · ${fmt(r.montant)}` })) },
    { title: 'Avoirs', icon: Undo2, path: '/avoirs', items: avoirs.data.map(a => ({ id: a.id, q: a.numero, label: a.numero, hint: `${cliName(a.client_id)} · −${fmt(a.montant_ttc)}` })) },
    { title: 'Produits & services', icon: Package, path: '/produits', items: produits.data.map(p => ({ id: p.id, q: p.nom, label: p.nom, hint: fmt(p.prix) })) },
  ], [clients.data, factures.data, devis.data, recus.data, avoirs.data, produits.data, cliName, fmt]);

  // Filtrage sur toutes les données (pas seulement les 50 premières), puis 50 résultats au plus par groupe
  const resultats = useMemo(() => groups.map(g => ({
    ...g,
    items: g.items.filter(it => correspond(`${it.label} ${it.hint}`, q)).slice(0, MAX_PAR_GROUPE),
  })), [groups, q]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Rechercher (Ctrl + K)"
        className={compact
          ? 'w-11 h-11 rounded-lg bg-background border border-border flex items-center justify-center hover:border-primary transition-all'
          : 'hidden lg:flex items-center gap-2 h-9 w-72 px-3 rounded-lg bg-background border border-border text-sm text-muted-foreground hover:border-primary transition-all'}
      >
        <Search className="w-4 h-4" />
        {!compact && <><span className="flex-1 text-left">Rechercher un client, une facture…</span><kbd className="text-[11px] border border-border rounded px-1.5 py-0.5">Ctrl K</kbd></>}
      </button>
      <CommandDialog open={open} onOpenChange={o => { setOpen(o); if (!o) setQ(''); }} shouldFilter={false}>
        <CommandInput placeholder="Nom du client, n° de facture, de devis, de reçu…" value={q} onValueChange={setQ} />
        <CommandList className="max-h-[60vh]">
          <CommandEmpty>Aucun résultat.</CommandEmpty>
          {resultats.map(g => g.items.length > 0 && (
            <CommandGroup key={g.title} heading={g.title}>
              {g.items.map(it => (
                <CommandItem key={it.id} value={`${g.title}-${it.id}`} onSelect={() => go(g.path, it.q)} className="gap-2.5 py-2.5">
                  <g.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="font-semibold truncate">{it.label}</span>
                  <span className="ml-auto text-xs text-muted-foreground truncate max-w-[45%]">{it.hint}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
