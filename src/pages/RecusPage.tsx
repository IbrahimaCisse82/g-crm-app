import { useState } from 'react';
import { Receipt, FileText, Trash2, Save, Download } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PaginationControls } from '@/components/PaginationControls';
import { DateFilter } from '@/components/DateFilter';
import { TableSkeleton } from '@/components/LoadingSkeleton';
import { usePagination } from '@/hooks/usePagination';
import { useDateFilter } from '@/hooks/useDateFilter';
import { exportCsv } from '@/utils/exportCsv';
import { toast } from 'sonner';
import { useUrlSearch } from '@/hooks/useUrlSearch';
import { HelpTip } from '@/components/ux/HelpTip';
import { RowActions, type RowAction } from '@/components/ux/RowActions';
import { isWholeFcfa, checkDocDate } from '@/lib/validation';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import { CompteChoix, compteDuPaiement } from '@/components/CompteChoix';
import { usePayment } from '@/hooks/usePayment';
import { montantDu } from '@/lib/fiscal';
import { downloadPdf } from '@/utils/generatePdf';
import { useProGate } from '@/hooks/useProGate';
import { formatDate } from '@/lib/formatDate';
import { PAYMENT_MODES } from '@/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DocNumber, DocumentViewer } from '@/components/DocumentViewer';
import type { PdfData } from '@/utils/generatePdf';
import { errorMessage } from '@/lib/errors';

const defaultForm = {
  client_id: '',
  facture_id: '',
  date_recu: new Date().toISOString().slice(0, 10),
  montant: 0,
  mode_paiement: 'Espèce',
  compte: '',
  reference: '',
  description: '',
  notes: '',
};

export default function RecusPage() {
  const { recus, clients, factures, entreprise, journal, comptes, cliName, fmt } = useApp();
  const { submitPayment } = usePayment();
  // Factures encore à encaisser (reste dû > 0)
  const resteDu = (f: typeof factures.data[0]) => Math.max(0, Math.round(montantDu(f) - (f.montant_regle || 0)));
  const aEncaisser = factures.data.filter(f => f.statut !== 'Annulée' && resteDu(f) > 0);
  const { limits, requirePro, proGate } = useProGate();
  const [search, setSearch] = useUrlSearch();
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; numero: string } | null>(null);
  const [saving, setSaving] = useState(false);

  let pre = recus.data;
  if (search) {
    const q = search.toLowerCase();
    pre = pre.filter(r => r.numero?.toLowerCase().includes(q) || cliName(r.client_id).toLowerCase().includes(q));
  }
  const { filtered, month, setMonth, availableMonths } = useDateFilter(pre, 'date_recu');
  const pagination = usePagination(filtered);

  const openNew = () => { setForm(defaultForm); setShowModal(true); };

  const actionsFor = (r: typeof recus.data[0]): RowAction[] => [
    { label: 'Télécharger le PDF', icon: FileText, onClick: () => requirePro(limits.canExportPdf, 'Export PDF', () => generateRecuPdf(r)) },
  ];

  const save = async () => {
    clearFieldErrors();
    if (!form.client_id) { fieldError('Client', 'Choisissez le client qui a payé'); return; }
    if (!isWholeFcfa(Number(form.montant))) { fieldError('Montant', 'Saisissez un montant entier en FCFA (au moins 1)'); return; }
    const dateErr = checkDocDate(form.date_recu, 'La date');
    if (dateErr) { fieldError('Date', dateErr); return; }
    const fac = form.facture_id ? factures.data.find(f => f.id === form.facture_id) : null;
    if (fac) {
      if (fac.client_id && fac.client_id !== form.client_id) { fieldError('Facture', `${fac.numero} appartient à un autre client`); return; }
      if (Number(form.montant) > resteDu(fac)) { fieldError('Montant', `Il reste ${fmt(resteDu(fac))} à encaisser sur ${fac.numero}`); return; }
    }
    const { compte, manquant } = compteDuPaiement(comptes.data, form.mode_paiement, form.compte);
    if (manquant) { fieldError(form.mode_paiement === 'Virement' || form.mode_paiement === 'Chèque' ? 'Compte bancaire' : `Compte ${form.mode_paiement}`, 'Choisissez le compte qui reçoit le paiement'); return; }
    setSaving(true);
    try {
      if (fac) {
        // Encaissement d'une facture : paiement + écriture au journal + reçu, en une seule action
        const res = await submitPayment({ factureId: fac.id, amount: Number(form.montant), mode_paiement: form.mode_paiement, date_operation: form.date_recu, reference: form.reference, compte });
        toast.success(`${fmt(Number(form.montant))} encaissés sur ${fac.numero}${res.recuNumero ? ` — reçu ${res.recuNumero} émis` : ''}`);
      } else {
        // Encaissement sans facture (acompte, vente au comptoir) : reçu + recette dans la trésorerie
        await recus.add({
          numero: '',
          client_id: form.client_id,
          facture_id: null,
          date_recu: form.date_recu,
          montant: Number(form.montant),
          mode_paiement: form.mode_paiement,
          reference: form.reference || '',
          description: form.description || '',
          notes: form.notes || '',
        });
        await journal.add({
          libelle: `Encaissement ${cliName(form.client_id)}${form.description ? ' — ' + form.description : ''}`.slice(0, 200),
          type: 'Recette',
          montant: Number(form.montant),
          mode_paiement: form.mode_paiement,
          compte: compte || '',
          date_operation: form.date_recu,
          categorie: 'Encaissement divers',
          facture_id: null,
        } as never);
        toast.success(`Reçu émis et ${fmt(Number(form.montant))} ajoutés à la trésorerie`);
      }
      setShowModal(false);
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Erreur'));
    }
    setSaving(false);
  };

  const del = async () => {
    if (!deleteTarget) return;
    try {
      await recus.remove(deleteTarget.id);
      toast.success('Reçu supprimé');
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Erreur'));
    }
    setDeleteTarget(null);
  };

  const handleExport = () => {
    exportCsv('recus', ['N°', 'Client', 'Date', 'Montant', 'Mode', 'Référence', 'Description'],
      filtered.map(r => [r.numero, cliName(r.client_id), r.date_recu, String(r.montant), r.mode_paiement, r.reference || '', r.description || '']));
    toast.success('Export CSV téléchargé');
  };

  const factureRef = (id: string | null) => factures.data.find(f => f.id === id)?.numero || null;

  const [viewId, setViewId] = useState<string | null>(null);
  const viewed = recus.data.find(r => r.id === viewId) || null;
  const generateRecuPdf = (r: typeof recus.data[0]) => downloadPdf(recuPdf(r));
  const recuPdf = (r: typeof recus.data[0]): PdfData => ({
    type: 'recu',
    numero: r.numero,
    date: r.date_recu,
    client: cliName(r.client_id),
    articles: [],
    montant_ht: r.montant,
    montant_tva: 0,
    montant_ttc: r.montant,
    tva_pct: 0,
    mode_paiement: r.mode_paiement,
    reference: r.reference,
    description: r.description,
    facture_ref: factureRef(r.facture_id),
    notes: r.notes,
    entreprise: entreprise.data,
  });

  const thClass = "px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-left border-b border-border bg-background";

  return (
    <div>
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
        <div className="px-4 py-3 border-b border-border">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-extrabold text-sm text-foreground">Reçus ({filtered.length})</h3>
            <button onClick={openNew} className="gradient-primary text-primary-foreground border-none py-1.5 px-3 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all lg:hidden">＋ Encaisser</button>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <input className="bg-background border-[1.5px] border-border rounded-lg py-1.5 px-2.5 text-xs text-foreground outline-none basis-full sm:basis-auto flex-1 min-w-0 sm:min-w-[140px] sm:max-w-[240px]" placeholder="N°, client..." value={search} onChange={e => setSearch(e.target.value)} />
            <DateFilter month={month} setMonth={setMonth} availableMonths={availableMonths} />
            <button aria-label="Exporter CSV" onClick={handleExport} className="bg-background border-[1.5px] border-border text-muted-foreground py-1.5 px-2.5 rounded-lg text-xs font-bold hover:border-primary hover:text-primary transition-all" title="Exporter CSV"><Download className="h-3.5 w-3.5" /></button>
            <button onClick={openNew} className="gradient-primary text-primary-foreground border-none py-1.5 px-3 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all hidden lg:inline-flex">＋ Encaisser</button>
          </div>
        </div>

        {/* Mobile */}
        <div className="xl:hidden">
          {recus.isLoading ? <TableSkeleton rows={5} cols={3} /> : (
            pagination.items.length ? pagination.items.map(r => (
              <div key={r.id} className="px-4 py-3 border-b border-border">
                <div className="flex items-center justify-between mb-1">
                  <DocNumber numero={r.numero} onOpen={() => setViewId(r.id)} className="text-sm" />
                  <span className="font-bold text-sm text-success">{fmt(r.montant)}</span>
                </div>
                <div className="text-[10.5px] text-muted-foreground truncate">{cliName(r.client_id)} · {formatDate(r.date_recu)} · {r.mode_paiement}</div>
                <div className="mt-2.5"><RowActions actions={actionsFor(r)} subject={`le reçu ${r.numero}`} /></div>
              </div>
            )) : (
              <div className="text-center py-10 text-muted-foreground">
                <Receipt className="h-10 w-10 mx-auto opacity-30 mb-2" />
                <div className="text-sm">Aucun reçu</div>
              </div>
            )
          )}
        </div>

        {/* Desktop */}
        <div className="hidden xl:block overflow-x-auto">
          {recus.isLoading ? <TableSkeleton rows={5} cols={6} /> : (
            <table className="w-full border-collapse min-w-[700px]">
              <thead>
                <tr>
                  <th className={thClass}>N°</th>
                  <th className={thClass}>Client</th>
                  <th className={thClass}>Date</th>
                  <th className={thClass}>Montant</th>
                  <th className={thClass}>Mode</th>
                  <th className={thClass}>Référence</th>
                  <th className={thClass}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagination.items.length ? pagination.items.map(r => (
                  <tr key={r.id} className="hover:bg-background transition-colors">
                    <td className="px-3.5 py-3 text-sm border-b border-border"><DocNumber numero={r.numero} onOpen={() => setViewId(r.id)} /></td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border cell-wrap" title={cliName(r.client_id)}>{cliName(r.client_id)}</td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border">{formatDate(r.date_recu)}</td>
                    <td className="px-3.5 py-3 text-sm font-bold text-success border-b border-border">{fmt(r.montant)}</td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border">{r.mode_paiement}</td>
                    <td className="px-3.5 py-3 text-sm text-muted-foreground border-b border-border">{r.reference || '—'}</td>
                    <td className="px-3.5 py-3 text-sm border-b border-border">
                      <RowActions compact actions={actionsFor(r)} subject={`le reçu ${r.numero}`} />
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="text-center py-10 text-muted-foreground">
                    <Receipt className="h-10 w-10 mx-auto opacity-30 mb-2" />
                    <div className="text-sm">Aucun reçu</div>
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        <PaginationControls {...pagination} />
      </div>

      <ConfirmDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)} title={`Supprimer le reçu ${deleteTarget?.numero} ?`} description="Cette action est irréversible." onConfirm={del} confirmLabel="Supprimer" />

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-1.5">Encaisser un paiement <HelpTip term="recu" /></DialogTitle>
            <p className="text-[13px] text-muted-foreground leading-snug">Le reçu est émis automatiquement, la facture et la trésorerie sont mises à jour.</p>
          </DialogHeader>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Client *</label>
              <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none focus:border-primary" value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })}>
                <option value="">— Sélectionner —</option>
                {clients.data.map(c => <option key={c.id} value={c.id}>{c.prenom} {c.nom}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Facture à encaisser</label>
              <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm focus:border-primary" value={form.facture_id} onChange={e => {
                const f = factures.data.find(x => x.id === e.target.value);
                setForm({ ...form, facture_id: e.target.value, client_id: f?.client_id || form.client_id, montant: f ? resteDu(f) : form.montant });
              }}>
                <option value="">— Aucune (acompte, vente au comptoir) —</option>
                {aEncaisser.filter(f => !form.client_id || f.client_id === form.client_id).map(f => <option key={f.id} value={f.id}>{f.numero} — reste {fmt(resteDu(f))}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Date</label>
              <input type="date" className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm focus:border-primary" value={form.date_recu} onChange={e => setForm({ ...form, date_recu: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Montant *</label>
              <input type="number" inputMode="decimal" min="1" className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm focus:border-primary" value={form.montant || ''} onChange={e => setForm({ ...form, montant: Number(e.target.value) })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Mode</label>
              <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm focus:border-primary" value={form.mode_paiement} onChange={e => setForm({ ...form, mode_paiement: e.target.value, compte: '' })}>
                {PAYMENT_MODES.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 empty:hidden"><CompteChoix comptes={comptes.data} mode={form.mode_paiement} value={form.compte} onChange={v => setForm({ ...form, compte: v })} id="recu-compte" /></div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Référence transaction</label>
              <input className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm focus:border-primary" value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5 lg:col-span-2">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Description</label>
              <textarea className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm focus:border-primary resize-y min-h-[60px]" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} maxLength={500} />
            </div>
          </div>
          <DialogFooter>
            <button onClick={() => setShowModal(false)} className="bg-card border-[1.5px] border-border text-muted-foreground py-2 px-4 rounded-lg text-xs font-bold">Annuler</button>
            <button onClick={save} disabled={saving} className="gradient-primary text-primary-foreground border-none py-2 px-4 rounded-lg text-xs font-bold shadow-primary disabled:opacity-60 flex items-center gap-1.5">
              {saving ? 'Encaissement…' : <><Save className="h-3.5 w-3.5" /> Enregistrer</>}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {proGate}

      <DocumentViewer data={viewed ? recuPdf(viewed) : null} onClose={() => setViewId(null)} />
    </div>
  );
}
