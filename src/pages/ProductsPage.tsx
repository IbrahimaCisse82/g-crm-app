import { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { Pencil, Trash2, Download, Save, Package } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PaginationControls } from '@/components/PaginationControls';
import { TableSkeleton } from '@/components/LoadingSkeleton';
import { usePagination } from '@/hooks/usePagination';
import { useSortableTable } from '@/hooks/useSortableTable';
import { exportCsv } from '@/utils/exportCsv';
import { toast } from 'sonner';
import { useUrlSearch } from '@/hooks/useUrlSearch';
import { RowActions, type RowAction } from '@/components/ux/RowActions';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { isWholeAmount, norm } from '@/lib/validation';
import { activiteOf, catalogueLabel, typeParDefaut, uniteParDefaut } from '@/lib/activite';
import { errorMessage } from '@/lib/errors';

export default function ProductsPage() {
  const { produits, fmt, createModalTrigger, entreprise } = useApp();
  // Activité de l'entreprise : produits seuls, services seuls ou les deux
  const act = activiteOf(entreprise.data);
  const blank = () => ({ nom: '', type: typeParDefaut(act) as string, prix: 0, unite: uniteParDefaut(act), description: '' });
  const showTypeTabs = act === 'mixte' || produits.data.some(p => (p.type || 'Service') !== typeParDefaut(act));
  const [search, setSearch] = useUrlSearch();
  const [typeFilter, setTypeFilter] = useState<'all' | 'Service' | 'Produit'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(blank);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; nom: string } | null>(null);
  const triggerRef = useRef(createModalTrigger);

  let filtered = produits.data;
  if (typeFilter !== 'all') filtered = filtered.filter(p => p.type === typeFilter);
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(p => (p.nom + ' ' + p.description + ' ' + p.type).toLowerCase().includes(q));
  }

  const { sorted, toggleSort, sortIndicator } = useSortableTable(filtered);
  const pagination = usePagination(sorted);

  const openNew = () => { setEditId(null); setForm(blank()); setShowModal(true); };
  const openEdit = (p: typeof produits.data[0]) => { setEditId(p.id); setForm({ nom: p.nom, type: p.type || 'Service', prix: p.prix, unite: p.unite || 'forfait', description: p.description || '' }); setShowModal(true); };

  useEffect(() => {
    if (createModalTrigger > triggerRef.current) openNew();
    triggerRef.current = createModalTrigger;
  }, [createModalTrigger]);

  const actionsFor = (p: typeof produits.data[0]): RowAction[] => [
    { label: 'Modifier', icon: Pencil, onClick: () => openEdit(p) },
    { label: 'Supprimer', icon: Trash2, destructive: true, onClick: () => setDeleteTarget({ id: p.id, nom: p.nom }) },
  ];

  const save = async () => {
    clearFieldErrors();
    if (!form.nom.trim()) { fieldError('Nom', 'Donnez un nom au produit ou service'); return; }
    if (!Number.isFinite(form.prix) || form.prix < 0) { fieldError('Prix', 'Le prix ne peut pas être négatif'); return; }
    if (!isWholeAmount(form.prix)) { fieldError('Prix', 'Le prix doit être un montant entier en FCFA, sans centimes'); return; }
    if (produits.data.some(p => p.id !== editId && norm(p.nom) === norm(form.nom))) { fieldError('Nom', 'Un produit ou service porte déjà ce nom'); return; }
    try {
      if (editId) await produits.update(editId, form);
      else await produits.add(form);
      setShowModal(false);
      toast.success(editId ? 'Produit modifié' : form.type === 'Produit' ? 'Produit ajouté et suivi en stock' : 'Service ajouté',
        !editId && form.type === 'Produit' ? { description: 'Stock de départ : 0. Faites un « Inventaire » dans Stock pour saisir la quantité en main.' } : undefined);
    } catch (e: unknown) { toast.error(errorMessage(e, 'Erreur')); }
  };

  const del = async () => {
    if (!deleteTarget) return;
    try { await produits.remove(deleteTarget.id); toast.success('Supprimé'); }
    catch (e: unknown) { toast.error(errorMessage(e, 'Erreur')); }
    setDeleteTarget(null);
  };

  const handleExport = () => {
    exportCsv('produits', ['Nom', 'Type', 'Prix', 'Unité', 'Description'],
      filtered.map(p => [p.nom, p.type || '', String(p.prix), p.unite || '', p.description || '']));
    toast.success('Export CSV téléchargé');
  };

  const thClass = "px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-left border-b border-border bg-background cursor-pointer hover:text-primary transition-colors select-none";

  return (
    <div>
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
        <div className="px-4 py-3 border-b border-border">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-extrabold text-sm text-foreground">{catalogueLabel(act)} ({filtered.length})</h3>
            <button onClick={openNew} className="gradient-primary text-primary-foreground border-none py-1.5 px-3 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all lg:hidden">＋ Nouveau</button>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <input className="bg-background border-[1.5px] border-border rounded-lg py-1.5 px-2.5 text-xs text-foreground outline-none basis-full sm:basis-auto flex-1 min-w-0 sm:min-w-[140px] sm:max-w-[240px] font-sans placeholder:text-muted-foreground focus:border-primary focus:ring-[3px] focus:ring-primary/10" placeholder="Rechercher..." value={search} onChange={e => { setSearch(e.target.value); pagination.resetPage(); }} />
            <button aria-label="Exporter CSV" onClick={handleExport} className="bg-background border-[1.5px] border-border text-muted-foreground py-1.5 px-2.5 rounded-lg text-xs font-bold hover:border-primary hover:text-primary transition-all" title="Exporter CSV"><Download className="h-3.5 w-3.5" /></button>
            <button onClick={openNew} className="gradient-primary text-primary-foreground border-none py-1.5 px-3 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all hidden lg:inline-flex">＋ Nouveau</button>
          </div>
        </div>
        {showTypeTabs && <div className="px-4 py-2 border-b border-border">
          <div className="flex gap-2">
            {(['all', 'Service', 'Produit'] as const).map(t => (
              <button key={t} onClick={() => { setTypeFilter(t); pagination.resetPage(); }}
                className={`border-[1.5px] rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition-all ${typeFilter === t ? 'bg-primary/10 text-primary border-primary' : 'bg-background border-border text-muted-foreground hover:bg-card'}`}>
                {t === 'all' ? 'Tous' : t === 'Service' ? 'Services' : 'Produits'}
              </button>
            ))}
          </div>
        </div>}
        <div className="xl:hidden">
          {produits.isLoading ? <TableSkeleton rows={5} cols={3} /> : (
            pagination.items.length ? pagination.items.map(p => (
              <div key={p.id} className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-foreground truncate">{p.nom}</div>
                  <div className="text-[10.5px] text-muted-foreground truncate">{p.type} · {p.unite} {p.description ? `· ${p.description}` : ''}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-sm text-foreground">{fmt(p.prix)}</span>
                  <RowActions actions={actionsFor(p)} subject={p.nom} />
                </div>
              </div>
            )) : (
              <div className="text-center py-10 text-muted-foreground">
                <Package className="h-10 w-10 mx-auto opacity-30 mb-2" />
                <div className="text-sm">Aucun produit</div>
              </div>
            )
          )}
        </div>
        <div className="hidden xl:block overflow-x-auto">
          {produits.isLoading ? <TableSkeleton rows={5} cols={6} /> : (
            <table className="w-full border-collapse min-w-[560px]">
              <thead>
                <tr>
                  <th className={thClass} onClick={() => toggleSort('nom')}>Nom{sortIndicator('nom')}</th>
                  <th className={thClass} onClick={() => toggleSort('type')}>Type{sortIndicator('type')}</th>
                  <th className={thClass} onClick={() => toggleSort('prix')}>Prix unitaire{sortIndicator('prix')}</th>
                  <th className={thClass} onClick={() => toggleSort('unite')}>Unité{sortIndicator('unite')}</th>
                  <th className={thClass}>Description</th>
                  <th className="px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-left border-b border-border bg-background">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagination.items.length ? pagination.items.map(p => (
                  <tr key={p.id} className="hover:bg-background transition-colors">
                    <td className="px-3.5 py-3 text-sm font-bold text-foreground border-b border-border cell-wrap" title={p.nom || undefined}>{p.nom}</td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border">{p.type}</td>
                    <td className="px-3.5 py-3 text-sm font-bold text-foreground border-b border-border">{fmt(p.prix)}</td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border">{p.unite}</td>
                    <td className="px-3.5 py-3 text-sm text-muted-foreground border-b border-border cell-wrap" title={p.description || undefined}>{p.description}</td>
                    <td className="px-3.5 py-3 text-sm border-b border-border">
                      <RowActions compact actions={actionsFor(p)} subject={p.nom} />
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="text-center py-10 text-muted-foreground">
                    <Package className="h-10 w-10 mx-auto opacity-30 mb-2" />
                    <div className="text-sm">Aucun produit</div>
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        <PaginationControls {...pagination} />
      </div>

      <ConfirmDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)} title={`Supprimer "${deleteTarget?.nom}" ?`} description="Ce produit sera définitivement supprimé." onConfirm={del} confirmLabel="Supprimer" />

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>{editId ? 'Modifier Produit' : 'Nouveau Produit'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Nom *</label>
              <input className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} />
            </div>
            <div className={`grid ${act === 'mixte' || form.type !== typeParDefaut(act) ? 'grid-cols-3' : 'grid-cols-2'} gap-3`}>
              {(act === 'mixte' || form.type !== typeParDefaut(act)) && <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Type</label>
                <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                  <option>Service</option>
                  <option>Produit</option>
                </select>
              </div>}
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Prix</label>
                <input type="number" min={0} inputMode="decimal" className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.prix} onChange={e => setForm({ ...form, prix: Number(e.target.value) })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Unité</label>
                <input className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.unite} onChange={e => setForm({ ...form, unite: e.target.value })} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Description</label>
              <textarea className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans resize-y min-h-[70px] focus:border-primary w-full" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <button onClick={() => setShowModal(false)} className="bg-card border-[1.5px] border-border text-muted-foreground py-2 px-4 rounded-lg text-xs font-bold hover:bg-background transition-all">Annuler</button>
            <button onClick={save} className="gradient-primary text-primary-foreground border-none py-2 px-4 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all flex items-center gap-1.5"><Save className="h-3.5 w-3.5" /> Enregistrer</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
