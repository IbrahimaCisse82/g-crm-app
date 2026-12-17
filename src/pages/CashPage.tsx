import { computeTreasury } from '@/lib/treasury';
import { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { Pencil, Trash2, Save, Banknote, Smartphone, Landmark, Wallet } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CardSkeleton } from '@/components/LoadingSkeleton';
import { toast } from 'sonner';
import { HelpTip } from '@/components/ux/HelpTip';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import { isValidPhone, sameNumber, isWholeAmount } from '@/lib/validation';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { errorMessage } from '@/lib/errors';

export default function CashPage() {
  const { comptes, journal, fmt, createModalTrigger } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ operateur: 'Wave', numero: '', titulaire: '', solde: 0 });
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [search, setSearch] = useState('');
  const triggerRef = useRef(createModalTrigger);

  const icons: Record<string, string> = { Wave: '🔵', 'Orange Money': '🟠', 'Yas Money': '🟣' };

  const treasury = computeTreasury(journal.data, comptes.data);
  const soldeCaisse = treasury.caisse.solde;
  const soldeBanque = treasury.banque.solde;
  const mmTot = treasury.mobileMoney;
  const mmCards = treasury.comptes;
  const nonRattaches = treasury.nonRattaches;

  const filteredMmCards = search
    ? mmCards.filter(({ mm }) => (mm.operateur + ' ' + mm.numero + ' ' + mm.titulaire).toLowerCase().includes(search.toLowerCase()))
    : mmCards;

  const total = treasury.total;

  const openNew = () => {
    setEditId(null);
    setForm({ operateur: 'Wave', numero: '', titulaire: '', solde: 0 });
    setShowModal(true);
  };

  const openEdit = (mm: typeof comptes.data[0]) => {
    setEditId(mm.id);
    setForm({ operateur: mm.operateur, numero: mm.numero, titulaire: mm.titulaire, solde: mm.solde });
    setShowModal(true);
  };

  useEffect(() => {
    if (createModalTrigger > triggerRef.current) openNew();
    triggerRef.current = createModalTrigger;
  }, [createModalTrigger]);

  if (comptes.isLoading || journal.isLoading) {
    return (
      <div>
        <div className="grid grid-cols-3 gap-3 mb-3.5">
          {[1,2,3].map(i => <CardSkeleton key={i} />)}
        </div>
        <div className="h-16 bg-card border border-border rounded-xl animate-pulse mb-4" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-card border border-border rounded-xl h-48 animate-pulse" />
          <div className="bg-card border border-border rounded-xl h-48 animate-pulse" />
        </div>
      </div>
    );
  }

  const save = async () => {
    clearFieldErrors();
    if (!form.numero) { fieldError('Numéro', 'Saisissez le numéro Mobile Money'); return; }
    if (!isValidPhone(form.numero)) { fieldError('Numéro', 'Numéro invalide : au moins 8 chiffres (ex. 77 123 45 67)'); return; }
    if (Number(form.solde) < 0) { fieldError('Solde initial', 'Le solde initial ne peut pas être négatif'); return; }
    if (!isWholeAmount(Number(form.solde))) { fieldError('Solde initial', 'Saisissez un montant entier en FCFA, sans centimes'); return; }
    if (comptes.data.some(c => c.id !== editId && c.operateur === form.operateur && sameNumber(c.numero, form.numero))) {
      fieldError('Numéro', `Un compte ${form.operateur} avec ce numéro existe déjà`); return;
    }
    try {
      if (editId) {
        await comptes.update(editId, form);
        toast.success('Compte modifié');
      } else {
        await comptes.add(form);
        toast.success('Compte ajouté');
      }
      setShowModal(false);
    } catch (e: unknown) { toast.error(errorMessage(e, 'Erreur')); }
  };

  const del = async () => {
    if (!deleteTarget) return;
    try { await comptes.remove(deleteTarget.id); toast.success('Supprimé'); }
    catch (e: unknown) { toast.error(errorMessage(e, 'Erreur')); }
    setDeleteTarget(null);
  };

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 lg:gap-3 [&>*]:min-w-0 mb-3.5">
        <div className="bg-card border border-border rounded-xl p-3 lg:p-4 relative overflow-hidden shadow-card flex items-center gap-3 sm:block">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-primary to-secondary" />
          <div className="text-lg lg:text-2xl sm:mb-1 lg:mb-2 shrink-0 text-success"><Banknote className="h-6 w-6 lg:h-7 lg:w-7" /></div>
          <div className={`font-black text-base sm:text-xs lg:text-lg min-w-0 truncate ${soldeCaisse >= 0 ? '' : 'text-destructive'}`}>{fmt(soldeCaisse)}</div>
          <div className="text-[9px] lg:text-[11px] text-muted-foreground ml-auto sm:ml-0 shrink-0">Caisse</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-3 lg:p-4 relative overflow-hidden shadow-card flex items-center gap-3 sm:block">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-secondary to-primary" />
          <div className="text-lg lg:text-2xl sm:mb-1 lg:mb-2 shrink-0 text-primary"><Smartphone className="h-6 w-6 lg:h-7 lg:w-7" /></div>
          <div className="font-black text-base sm:text-xs lg:text-lg min-w-0 truncate">{fmt(mmTot)}</div>
          <div className="text-[9px] lg:text-[11px] text-muted-foreground ml-auto sm:ml-0 shrink-0">Mobile Money</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-3 lg:p-4 relative overflow-hidden shadow-card flex items-center gap-3 sm:block">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-primary to-success" />
          <div className="text-lg lg:text-2xl sm:mb-1 lg:mb-2 shrink-0 text-secondary"><Landmark className="h-6 w-6 lg:h-7 lg:w-7" /></div>
          <div className="font-black text-base sm:text-xs lg:text-lg min-w-0 truncate">{fmt(soldeBanque)}</div>
          <div className="text-[9px] lg:text-[11px] text-muted-foreground ml-auto sm:ml-0 shrink-0">Banque</div>
        </div>
      </div>

      <div className="gradient-primary rounded-xl p-4 px-5 flex justify-between items-center text-primary-foreground mb-4 shadow-primary">
        <div className="text-sm font-bold opacity-85 flex items-center gap-2"><Wallet className="h-4 w-4" /> Trésorerie totale</div>
        <div className="font-black text-xl">{fmt(total)}</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-extrabold text-sm text-foreground flex items-center gap-1.5"><Smartphone className="h-4 w-4" /> Comptes Mobile Money</h3>
            <div className="flex gap-2 items-center">
              <input className="bg-background border-[1.5px] border-border rounded-lg py-1 px-2.5 text-xs text-foreground outline-none w-[120px] font-sans placeholder:text-muted-foreground focus:border-primary focus:ring-[3px] focus:ring-primary/10" placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)} />
              <button onClick={openNew} className="gradient-primary text-primary-foreground border-none py-1.5 px-3 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all">＋ Compte</button>
            </div>
          </div>
          <div className="p-4">
            {filteredMmCards.length ? filteredMmCards.map(({ mm, sol, mIn, mOut }) => (
              <div key={mm.id} className="bg-background border-[1.5px] border-border rounded-xl p-3 mb-2 hover:border-primary/30 transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-sm">{mm.operateur}</div>
                    <div className="text-[11px] text-muted-foreground truncate" title={`${mm.titulaire ? mm.titulaire + ' · ' : ''}${mm.numero}`}>
                      {mm.titulaire ? mm.titulaire + ' · ' : ''}<span className="whitespace-nowrap tabular-nums">{mm.numero}</span>
                    </div>
                  </div>
                  <div className={`font-black text-base whitespace-nowrap tabular-nums ${sol >= 0 ? 'text-success' : 'text-destructive'}`}>{fmt(sol)}</div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <div className="text-[11px] text-muted-foreground tabular-nums flex flex-wrap gap-x-2">
                    <span className="whitespace-nowrap">Initial {fmt(mm.solde)}</span>
                    {mIn > 0 && <span className="whitespace-nowrap text-success">Entrées +{fmt(mIn)}</span>}
                    {mOut > 0 && <span className="whitespace-nowrap text-destructive">Sorties −{fmt(mOut)}</span>}
                  </div>
                  <div className="flex gap-1 ml-auto">
                    <button onClick={() => openEdit(mm)} aria-label={`Modifier ${mm.operateur} ${mm.numero}`} className="h-9 px-2.5 rounded-lg text-[12px] font-semibold text-muted-foreground hover:text-primary hover:bg-card inline-flex items-center gap-1"><Pencil className="h-3.5 w-3.5" /> Modifier</button>
                    <button onClick={() => setDeleteTarget({ id: mm.id, label: `${mm.operateur} ${mm.numero}` })} aria-label={`Supprimer ${mm.operateur} ${mm.numero}`} className="h-9 px-2.5 rounded-lg text-[12px] font-semibold text-muted-foreground hover:text-destructive hover:bg-card inline-flex items-center gap-1"><Trash2 className="h-3.5 w-3.5" /> Supprimer</button>
                  </div>
                </div>
              </div>
            )) : (
              <div className="text-center py-7 text-muted-foreground text-sm px-4">
                Aucun compte Mobile Money
                {nonRattaches.length > 0 && (
                  <p className="mt-2 text-xs">
                    Des paiements {nonRattaches.map(o => o.operateur).join(' et ')} ({fmt(nonRattaches.reduce((t, o) => t + o.sol, 0))}) sont comptés dans la trésorerie.
                    Ajoutez le compte pour suivre son solde séparément.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
          <div className="px-4 py-3 border-b border-border">
            <h3 className="font-extrabold text-sm text-foreground">Récap par compte</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-left border-b border-border bg-background">Compte</th>
                  <th className="hidden 2xl:table-cell px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-left border-b border-border bg-background">Mode(s)</th>
                  <th className="px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-right border-b border-border bg-background">Solde</th>
                </tr>
              </thead>
              <tbody>
                <tr className="hover:bg-background">
                  <td className="px-3.5 py-3 text-sm font-bold border-b border-border cell-wrap"><span className="inline-flex items-center gap-1.5"><Banknote className="h-4 w-4" /> Caisse</span><span className="2xl:hidden block text-[11.5px] font-normal text-muted-foreground mt-0.5">Espèce</span></td>
                  <td className="hidden 2xl:table-cell px-3.5 py-3 text-[11.5px] text-muted-foreground border-b border-border cell-wrap">Espèce</td>
                  <td className={`px-3.5 py-3 text-sm font-bold border-b border-border text-right ${soldeCaisse >= 0 ? 'text-success' : 'text-destructive'}`}>{fmt(soldeCaisse)}</td>
                </tr>
                {mmCards.map(({ mm, sol }) => (
                  <tr key={mm.id} className="hover:bg-background">
                    <td className="px-3.5 py-3 text-sm font-bold border-b border-border cell-wrap"><span className="inline-flex items-center gap-1.5"><Smartphone className="h-4 w-4" /> {mm.operateur}</span><span className="2xl:hidden block text-[11.5px] font-normal text-muted-foreground mt-0.5">Mobile Money</span></td>
                  <td className="hidden 2xl:table-cell px-3.5 py-3 text-[11.5px] text-muted-foreground border-b border-border cell-wrap">Mobile Money</td>
                  <td className={`px-3.5 py-3 text-sm font-bold border-b border-border text-right ${sol >= 0 ? 'text-success' : 'text-destructive'}`}>{fmt(sol)}</td>
                  </tr>
                ))}
                {nonRattaches.map(o => (
                  <tr key={'orphan-' + o.operateur} className="hover:bg-background">
                    <td className="px-3.5 py-3 text-sm font-bold border-b border-border cell-wrap"><span className="inline-flex items-center gap-1.5"><Smartphone className="h-4 w-4" /> {o.operateur}</span><span className="2xl:hidden block text-[11.5px] font-normal text-muted-foreground mt-0.5">Mobile Money · sans compte créé <HelpTip term="mmSansCompte" /></span></td>
                  <td className="hidden 2xl:table-cell px-3.5 py-3 text-[11.5px] text-muted-foreground border-b border-border cell-wrap">Mobile Money · sans compte créé</td>
                  <td className={`px-3.5 py-3 text-sm font-bold border-b border-border text-right ${o.sol >= 0 ? 'text-success' : 'text-destructive'}`}>{fmt(o.sol)}</td>
                  </tr>
                ))}
                <tr className="hover:bg-background">
                  <td className="px-3.5 py-3 text-sm font-bold border-b border-border cell-wrap"><span className="inline-flex items-center gap-1.5"><Landmark className="h-4 w-4" /> Banque</span><span className="2xl:hidden block text-[11.5px] font-normal text-muted-foreground mt-0.5">Virement / Chèque</span></td>
                  <td className="hidden 2xl:table-cell px-3.5 py-3 text-[11.5px] text-muted-foreground border-b border-border cell-wrap">Virement / Chèque</td>
                  <td className={`px-3.5 py-3 text-sm font-bold border-b border-border text-right ${soldeBanque >= 0 ? 'text-success' : 'text-destructive'}`}>{fmt(soldeBanque)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-border flex justify-between items-center">
            <span className="text-xs font-bold text-muted-foreground">TOTAL</span>
            <span className="text-sm font-black text-primary">{fmt(total)}</span>
          </div>
        </div>
      </div>

      <ConfirmDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)} title="Supprimer ce compte ?" description={`Le compte "${deleteTarget?.label}" sera définitivement supprimé.`} onConfirm={del} confirmLabel="Supprimer" />

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{editId ? 'Modifier Compte' : 'Nouveau Compte Mobile Money'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Opérateur</label>
              <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.operateur} onChange={e => setForm({ ...form, operateur: e.target.value })}>
                <option>Wave</option>
                <option>Orange Money</option>
                <option>Yas Money</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Numéro *</label>
              <input className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.numero} onChange={e => setForm({ ...form, numero: e.target.value })} placeholder="77 123 45 67" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Titulaire</label>
              <input className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.titulaire} onChange={e => setForm({ ...form, titulaire: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Solde initial</label>
              <input type="number" className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.solde} onChange={e => setForm({ ...form, solde: Number(e.target.value) })} />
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
