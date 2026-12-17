import { useState } from 'react';
import { toast } from 'sonner';
import { Pencil, Trash2, Truck, Save } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RowActions } from '@/components/ux/RowActions';
import { Field, Panel, Empty, inputCls, btnPrimary, btnGhost } from '@/components/ux/kit';
import { useFournisseurs, useFacturesAchat } from '@/hooks/useModulesData';
import { useUrlSearch } from '@/hooks/useUrlSearch';
import { useApp } from '@/context/AppContext';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import { isValidEmail, isValidIdFiscal, norm } from '@/lib/validation';
import PhoneInput from '@/components/ux/PhoneInput';
import { phoneError, e164Digits, defaultCountry } from '@/lib/phone';
import { errorMessage } from '@/lib/errors';
import type { Fournisseur } from '@/types/modules';

const empty = { nom: '', telephone: '', email: '', ninea: '', adresse: '', notes: '' };

export default function FournisseursPage() {
  const { fmt, entreprise } = useApp();
  const homeIso = defaultCountry(entreprise.data?.pays);
  const fournisseurs = useFournisseurs();
  const achats = useFacturesAchat();
  const [search, setSearch] = useUrlSearch();
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<Fournisseur | null>(null);

  const dette = (id: string) => achats.data.filter(a => a.fournisseur_id === id).reduce((s, a) => s + (a.montant_ttc - (a.montant_regle || 0)), 0);
  const list = fournisseurs.data.filter(f => !search || norm(`${f.nom} ${f.telephone} ${f.email}`).includes(norm(search)));

  const openForm = (f?: Fournisseur) => {
    setEditId(f?.id ?? null);
    setForm(f ? { nom: f.nom, telephone: f.telephone || '', email: f.email || '', ninea: f.ninea || '', adresse: f.adresse || '', notes: f.notes || '' } : empty);
    setOpen(true);
  };

  const save = async () => {
    clearFieldErrors();
    const c = { ...form, nom: form.nom.trim(), telephone: form.telephone.trim(), email: form.email.trim(), ninea: form.ninea.trim() };
    if (!c.nom) return fieldError('Nom', 'Indiquez le nom du fournisseur');
    { const pe = phoneError(c.telephone, homeIso); if (pe) return fieldError('Téléphone', pe); }
    if (c.email && !isValidEmail(c.email)) return fieldError('Email', 'Adresse e-mail invalide (ex. nom@domaine.com)');
    if (!isValidIdFiscal(c.ninea)) return fieldError('NINEA', 'NINEA invalide : au moins 7 chiffres');
    const others = fournisseurs.data.filter(f => f.id !== editId);
    if (others.some(f => norm(f.nom) === norm(c.nom))) return fieldError('Nom', 'Un fournisseur porte déjà ce nom');
    if (c.telephone && others.some(f => f.telephone && e164Digits(f.telephone, homeIso) === e164Digits(c.telephone, homeIso))) return fieldError('Téléphone', 'Ce numéro est déjà celui d’un autre fournisseur');
    setSaving(true);
    try {
      if (editId) await fournisseurs.update(editId, c); else await fournisseurs.add(c);
      toast.success(editId ? 'Fournisseur modifié' : 'Fournisseur ajouté');
      setOpen(false);
    } catch (e: unknown) { toast.error(errorMessage(e, "Impossible d'enregistrer le fournisseur")); }
    setSaving(false);
  };

  const remove = async () => {
    if (!del) return;
    try { await fournisseurs.archive(del.id); toast.success('Fournisseur supprimé'); }
    catch (e: unknown) { toast.error(errorMessage(e, 'Suppression impossible')); }
    setDel(null);
  };

  return (
    <div>
      <Panel
        title={`Fournisseurs (${list.length})`}
        actions={<>
          <input className={`${inputCls} py-1.5 text-xs sm:w-[220px]`} placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)} />
          <button className={btnPrimary} onClick={() => openForm()}>＋ Fournisseur</button>
        </>}
      >
        {list.length ? list.map(f => {
          const d = dette(f.id);
          return (
            <div key={f.id} className="px-4 py-3 border-b border-border flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-foreground truncate">{f.nom}</div>
                <div className="text-[11px] text-muted-foreground truncate">{[f.telephone, f.email, f.ninea && `NINEA ${f.ninea}`].filter(Boolean).join(' · ') || '—'}</div>
              </div>
              <div className="text-right shrink-0">
                <div className={`font-bold text-sm ${d > 0 ? 'text-destructive' : 'text-muted-foreground'}`}>{fmt(d)}</div>
                <div className="text-[10.5px] text-muted-foreground">à payer</div>
              </div>
              <RowActions subject={f.nom} actions={[
                { label: 'Modifier', icon: Pencil, onClick: () => openForm(f) },
                { label: 'Supprimer', icon: Trash2, destructive: true, onClick: () => setDel(f) },
              ]} />
            </div>
          );
        }) : <Empty icon={<Truck className="h-10 w-10" />} text="Aucun fournisseur" action={<button className={btnPrimary} onClick={() => openForm()}>＋ Ajouter un fournisseur</button>} />}
      </Panel>

      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} title={`Supprimer « ${del?.nom} » ?`}
        description="Le fournisseur sera archivé (récupérable). Impossible s'il a des factures d'achat." onConfirm={remove} confirmLabel="Supprimer" />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader><DialogTitle>{editId ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}</DialogTitle></DialogHeader>
          <div className="grid gap-3.5">
            <Field label="Nom *"><input className={inputCls} value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} /></Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Téléphone" className="sm:col-span-2"><PhoneInput value={form.telephone} defaultIso={homeIso} onChange={v => setForm({ ...form, telephone: v })} /></Field>
              <Field label="Email"><input className={inputCls} type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="NINEA"><input className={inputCls} value={form.ninea} onChange={e => setForm({ ...form, ninea: e.target.value })} /></Field>
              <Field label="Adresse"><input className={inputCls} value={form.adresse} onChange={e => setForm({ ...form, adresse: e.target.value })} /></Field>
            </div>
            <Field label="Notes"><textarea className={`${inputCls} min-h-[60px]`} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          <DialogFooter>
            <button className={btnGhost} onClick={() => setOpen(false)}>Annuler</button>
            <button className={btnPrimary} onClick={save} disabled={saving}><Save className="h-3.5 w-3.5" /> Enregistrer</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
