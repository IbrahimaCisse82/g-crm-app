import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { Pencil, Trash2, Wallet, FileInput, Save, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RowActions } from '@/components/ux/RowActions';
import { Field, Panel, Empty, Kpi, Badge, inputCls, btnPrimary, btnGhost, chip } from '@/components/ux/kit';
import { useFournisseurs, useFacturesAchat } from '@/hooks/useModulesData';
import { useUrlSearch } from '@/hooks/useUrlSearch';
import { useApp } from '@/context/AppContext';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import { checkDocDate, lineError, todayISO, isWholeFcfa, soldeDuCompte, norm } from '@/lib/validation';
import { CompteChoix, compteDuPaiement } from '@/components/CompteChoix';
import { computeDocumentTotals } from '@/lib/invoiceCalc';
import { computeTreasury } from '@/lib/treasury';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/formatDate';
import { PAYMENT_MODES } from '@/types';
import { fiscalOptions } from '@/lib/fiscalOptions';
import { DocNumber } from '@/components/DocumentViewer';
import { ArticlePicker } from '@/components/ux/ArticlePicker';
import type { FactureAchat } from '@/types/modules';

type Line = { nom: string; quantite: number; prix_unitaire: number; tva_pct: number };
const newLine = (): Line => ({ nom: '', quantite: 1, prix_unitaire: 0, tva_pct: 18 });

export default function AchatsPage() {
  const { fmt, produits, journal, comptes, entreprise } = useApp();
  const fournisseurs = useFournisseurs();
  const achats = useFacturesAchat();
  const [search, setSearch] = useUrlSearch();
  const [filter, setFilter] = useState<'all' | 'À payer' | 'Partielle' | 'Payée'>('all');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ fournisseur_id: '', numero_fournisseur: '', date_facture: todayISO(), date_echeance: '', notes: '' });
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<FactureAchat | null>(null);
  const [payT, setPayT] = useState<FactureAchat | null>(null);
  const [pay, setPay] = useState({ montant: '', mode: 'Espèce', date: todayISO(), compte: '' });

  const fName = (id: string) => fournisseurs.data.find(f => f.id === id)?.nom || '—';
  const [viewA, setViewA] = useState<FactureAchat | null>(null);
  const reste = (a: FactureAchat) => Math.max(0, a.montant_ttc - (a.montant_regle || 0));
  const totals = useMemo(() => computeDocumentTotals(lines.filter(l => l.nom.trim()), 18), [lines]);
  const today = todayISO();

  const list = achats.data
    .filter(a => filter === 'all' || a.statut === filter)
    .filter(a => !search || norm(`${a.numero} ${a.numero_fournisseur} ${fName(a.fournisseur_id)}`).includes(norm(search)));
  const aPayer = achats.data.reduce((s, a) => s + reste(a), 0);
  const enRetard = achats.data.filter(a => reste(a) > 0 && a.date_echeance && a.date_echeance < today);

  const openForm = (a?: FactureAchat) => {
    setEditId(a?.id ?? null);
    setForm(a
      ? { fournisseur_id: a.fournisseur_id, numero_fournisseur: a.numero_fournisseur || '', date_facture: a.date_facture, date_echeance: a.date_echeance || '', notes: a.notes || '' }
      : { fournisseur_id: '', numero_fournisseur: '', date_facture: todayISO(), date_echeance: '', notes: '' });
    setLines(a ? a.articles.map(l => ({ nom: l.nom, quantite: l.quantite, prix_unitaire: l.prix_unitaire, tva_pct: l.tva_pct ?? 18 })) : [newLine()]);
    setOpen(true);
  };

  const setLine = (i: number, patch: Partial<Line>) => setLines(ls => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const pickProduct = (i: number, nom: string) => {
    // Prix d'achat : dernier prix payé pour cet article (jamais le prix de vente) ; sinon on garde la saisie.
    const key = nom.trim().toLowerCase();
    const last = key ? [...achats.data].sort((a, b) => (b.date_facture || '').localeCompare(a.date_facture || ''))
      .flatMap(a => a.articles || []).find(l => (l.nom || '').trim().toLowerCase() === key) : undefined;
    setLine(i, { nom, prix_unitaire: last ? Number(last.prix_unitaire) || 0 : lines[i].prix_unitaire });
  };

  const save = async () => {
    clearFieldErrors();
    if (!form.fournisseur_id) return fieldError('Fournisseur', 'Choisissez le fournisseur');
    const dErr = checkDocDate(form.date_facture, 'La date de la facture');
    if (dErr) return fieldError('Date de la facture', dErr);
    if (form.date_echeance && form.date_echeance < form.date_facture) return fieldError('Échéance', "L'échéance doit être après la date de la facture");
    const valid = lines.filter(l => l.nom.trim());
    if (!valid.length) return fieldError('Désignation', 'Ajoutez au moins un article');
    const bad = valid.map(lineError).find(Boolean);
    if (bad) return fieldError(bad.startsWith('Le prix') ? 'Prix HT' : 'Qté', bad);
    if (totals.totalTTC <= 0) return fieldError('Prix HT', 'Le total doit être supérieur à 0');
    if (form.numero_fournisseur.trim() && achats.data.some(a => a.id !== editId && a.fournisseur_id === form.fournisseur_id && norm(a.numero_fournisseur) === norm(form.numero_fournisseur)))
      return fieldError('N° de facture fournisseur', 'Cette facture de ce fournisseur est déjà enregistrée');
    const row = {
      fournisseur_id: form.fournisseur_id, numero_fournisseur: form.numero_fournisseur.trim(), date_facture: form.date_facture,
      date_echeance: form.date_echeance || null, notes: form.notes, articles: valid,
      montant_ht: totals.totalHT, montant_tva: totals.totalTVA, montant_ttc: totals.totalTTC,
    };
    setSaving(true);
    try {
      if (editId) await achats.update(editId, row); else await achats.add(row);
      toast.success(editId ? "Facture d'achat modifiée" : "Facture d'achat enregistrée");
      setOpen(false);
    } catch (e: unknown) { toast.error(errorMessage(e, "Impossible d'enregistrer la facture d'achat")); }
    setSaving(false);
  };

  const openPay = (a: FactureAchat) => { setPayT(a); setPay({ montant: String(reste(a)), mode: 'Espèce', date: todayISO(), compte: '' }); };
  const submitPay = async () => {
    if (!payT) return;
    clearFieldErrors();
    const m = Number(pay.montant);
    if (!isWholeFcfa(m)) return fieldError('Montant', 'Saisissez un montant entier en FCFA (au moins 1)');
    if (m > reste(payT)) return fieldError('Montant', `Il ne reste que ${fmt(reste(payT))} à payer`);
    const dErr = checkDocDate(pay.date, 'La date du paiement', { notBefore: payT.date_facture, notBeforeReason: 'date de la facture' });
    if (dErr) return fieldError('Date', dErr);
    const { compte, manquant } = compteDuPaiement(comptes.data, pay.mode, pay.compte);
    if (manquant) return fieldError(pay.mode === 'Virement' || pay.mode === 'Chèque' ? 'Compte bancaire' : `Compte ${pay.mode}`, 'Choisissez le compte qui paie');
    const { solde, support } = soldeDuCompte(computeTreasury(journal.data, comptes.data), pay.mode, compte);
    if (m > solde) return fieldError('Montant', `Fonds insuffisants : ${support} ne dispose que de ${fmt(Math.max(0, solde))}`);
    try {
      await achats.pay(payT.id, m, pay.mode, pay.date, compte);
      toast.success(m >= reste(payT) ? 'Facture fournisseur entièrement payée' : `Paiement partiel de ${fmt(m)} enregistré`);
      setPayT(null);
    } catch (e: unknown) { toast.error(errorMessage(e, 'Paiement impossible')); }
  };

  const remove = async () => {
    if (!del) return;
    try { await achats.archive(del.id); toast.success("Facture d'achat supprimée"); }
    catch (e: unknown) { toast.error(errorMessage(e, 'Suppression impossible')); }
    setDel(null);
  };

  const statusBadge = (a: FactureAchat) => a.statut === 'Payée' ? <Badge tone="success">Payée</Badge>
    : a.date_echeance && a.date_echeance < today ? <Badge tone="danger">En retard</Badge>
    : a.statut === 'Partielle' ? <Badge tone="warning">Partielle</Badge> : <Badge tone="muted">À payer</Badge>;

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 lg:gap-3 mb-4">
        <Kpi label="Reste à payer aux fournisseurs" value={fmt(aPayer)} tone={aPayer > 0 ? 'danger' : 'default'} />
        <Kpi label="Factures en retard" value={enRetard.length} tone={enRetard.length ? 'warning' : 'default'} hint={enRetard.length ? fmt(enRetard.reduce((s, a) => s + reste(a), 0)) : undefined} />
        {fiscalOptions(entreprise.data).tva && <Kpi label="TVA déductible (total)" value={fmt(achats.data.reduce((s, a) => s + a.montant_tva, 0))} />}
      </div>

      <Panel
        title={`Factures d'achat (${list.length})`}
        actions={<>
          <input className={`${inputCls} py-1.5 text-xs sm:w-[200px]`} placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)} />
          <button className={btnPrimary} onClick={() => fournisseurs.data.length ? openForm() : toast.error("Ajoutez d'abord un fournisseur")}>＋ Facture d'achat</button>
        </>}
      >
        <div className="px-4 py-2 border-b border-border flex gap-2 overflow-x-auto no-scrollbar">
          {(['all', 'À payer', 'Partielle', 'Payée'] as const).map(s => <button key={s} className={chip(filter === s)} onClick={() => setFilter(s)}>{s === 'all' ? 'Toutes' : s}</button>)}
        </div>
        {list.length ? list.map(a => (
          <div key={a.id} className="px-4 py-3 border-b border-border flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
            <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
              <div className="flex items-center gap-2 flex-wrap"><DocNumber numero={a.numero} onOpen={() => setViewA(a)} className="text-sm" />{statusBadge(a)}</div>
              <div className="text-[11px] text-muted-foreground sm:truncate">{fName(a.fournisseur_id)} · {formatDate(a.date_facture)}{a.numero_fournisseur ? ` · réf. ${a.numero_fournisseur}` : ''}{a.date_echeance ? ` · échéance ${formatDate(a.date_echeance)}` : ''}</div>
            </div>
            <div className="flex-1 sm:flex-none sm:text-right shrink-0">
              <div className="font-bold text-sm text-foreground">{fmt(a.montant_ttc)}</div>
              {a.statut !== 'Payée' && <div className="text-[10.5px] text-destructive">Reste {fmt(reste(a))}</div>}
            </div>
            <RowActions subject={a.numero || 'facture'} actions={[
              { label: 'Payer', icon: Wallet, primary: true, onClick: () => openPay(a), hidden: reste(a) <= 0 },
              { label: 'Modifier', icon: Pencil, onClick: () => openForm(a), hidden: (a.montant_regle || 0) > 0 },
              { label: 'Supprimer', icon: Trash2, destructive: true, onClick: () => setDel(a), hidden: (a.montant_regle || 0) > 0 },
            ]} />
          </div>
        )) : <Empty icon={<FileInput className="h-10 w-10" />} text={fournisseurs.data.length ? "Aucune facture d'achat" : 'Ajoutez d’abord un fournisseur'}
          action={fournisseurs.data.length ? undefined : <Link to="/fournisseurs" className={btnPrimary}>Aller aux fournisseurs</Link>} />}
      </Panel>

      <ConfirmDialog open={!!del} onOpenChange={() => setDel(null)} title={`Supprimer ${del?.numero} ?`} description="La facture d'achat (non payée) sera archivée et le stock éventuel ne sera pas modifié." onConfirm={remove} confirmLabel="Supprimer" />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editId ? "Modifier la facture d'achat" : "Nouvelle facture d'achat"}</DialogTitle></DialogHeader>
          <div className="grid gap-3.5">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Fournisseur *">
                <select className={inputCls} value={form.fournisseur_id} onChange={e => setForm({ ...form, fournisseur_id: e.target.value })}>
                  <option value="">— Sélectionner —</option>
                  {fournisseurs.data.map(f => <option key={f.id} value={f.id}>{f.nom}</option>)}
                </select>
              </Field>
              <Field label="N° de facture fournisseur"><input className={inputCls} value={form.numero_fournisseur} onChange={e => setForm({ ...form, numero_fournisseur: e.target.value })} /></Field>
              <Field label="Date de la facture"><input type="date" className={inputCls} max={today} value={form.date_facture} onChange={e => setForm({ ...form, date_facture: e.target.value })} /></Field>
              <Field label="Échéance"><input type="date" className={inputCls} min={form.date_facture} value={form.date_echeance} onChange={e => setForm({ ...form, date_echeance: e.target.value })} /></Field>
            </div>
            <div className="flex items-center justify-between"><span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Articles achetés</span>
              <button className="text-xs font-bold text-primary" onClick={() => setLines(ls => [...ls, newLine()])}>＋ Ajouter</button></div>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_70px_110px_90px_auto] gap-2 items-end border border-border rounded-lg p-2">
                <Field label="Désignation" className="col-span-2 sm:col-span-1"><ArticlePicker value={l.nom} onChange={v => pickProduct(i, v)} onPick={p => pickProduct(i, p.nom)} items={produits.data as never} fmt={fmt} placeholder="Article acheté : tapez pour chercher…" /></Field>
                <Field label="Qté"><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={l.quantite} onChange={e => setLine(i, { quantite: Number(e.target.value) })} /></Field>
                <Field label="Prix HT"><input type="number" min={0} inputMode="numeric" className={inputCls} value={l.prix_unitaire} onChange={e => setLine(i, { prix_unitaire: Number(e.target.value) })} /></Field>
                <Field label="TVA"><select className={inputCls} value={l.tva_pct} onChange={e => setLine(i, { tva_pct: Number(e.target.value) })}><option value={18}>18%</option><option value={10}>10%</option><option value={0}>0%</option></select></Field>
                <button aria-label={`Retirer la ligne ${l.nom || i + 1}`} className="h-10 w-10 inline-flex items-center justify-center text-destructive disabled:opacity-30" disabled={lines.length === 1} onClick={() => setLines(ls => ls.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>
              </div>
            ))}
            <div className="bg-background rounded-lg p-3 text-sm grid gap-1">
              <div className="flex justify-between"><span>Total HT</span><b>{fmt(totals.totalHT)}</b></div>
              <div className="flex justify-between"><span>{fiscalOptions(entreprise.data).tva ? 'TVA déductible' : 'TVA facturée par le fournisseur'}</span><b>{fmt(totals.totalTVA)}</b></div>
              <div className="flex justify-between text-base"><span className="font-bold">Total TTC</span><b className="text-primary">{fmt(totals.totalTTC)}</b></div>
            </div>
            <p className="text-[11px] text-muted-foreground">Les articles dont le nom correspond à un produit suivi en stock entrent automatiquement dans le stock.</p>
            <Field label="Notes"><textarea className={`${inputCls} min-h-[50px]`} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          <DialogFooter>
            <button className={btnGhost} onClick={() => setOpen(false)}>Annuler</button>
            <button className={btnPrimary} onClick={save} disabled={saving}><Save className="h-3.5 w-3.5" /> Enregistrer</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!payT} onOpenChange={o => !o && setPayT(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader><DialogTitle>Payer {payT?.numero} — {payT ? fName(payT.fournisseur_id) : ''}</DialogTitle></DialogHeader>
          {payT && <div className="grid gap-3">
            <div className="bg-background rounded-lg p-3 text-sm grid gap-1">
              <div className="flex justify-between"><span>Total TTC</span><b>{fmt(payT.montant_ttc)}</b></div>
              <div className="flex justify-between"><span>Déjà payé</span><b>{fmt(payT.montant_regle || 0)}</b></div>
              <div className="flex justify-between"><span className="font-bold">Reste à payer</span><b className="text-destructive">{fmt(reste(payT))}</b></div>
            </div>
            <Field label="Montant *"><input type="number" min={1} inputMode="numeric" className={inputCls} value={pay.montant} onChange={e => setPay({ ...pay, montant: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mode"><select className={inputCls} value={pay.mode} onChange={e => setPay({ ...pay, mode: e.target.value, compte: '' })}>{PAYMENT_MODES.map(m => <option key={m}>{m}</option>)}</select></Field>
              <Field label="Date"><input type="date" className={inputCls} max={today} min={payT.date_facture} value={pay.date} onChange={e => setPay({ ...pay, date: e.target.value })} /></Field>
            </div>
            <div className="empty:hidden"><CompteChoix comptes={comptes.data} mode={pay.mode} value={pay.compte} onChange={v => setPay({ ...pay, compte: v })} id="achat-compte" /></div>
            <p className="text-[11px] text-muted-foreground">Le paiement est enregistré comme dépense « Achats » au journal et réduit le solde du moyen de paiement choisi.</p>
          </div>}
          <DialogFooter>
            <button className={btnGhost} onClick={() => setPayT(null)}>Annuler</button>
            <button className={btnPrimary} onClick={submitPay}><Wallet className="h-3.5 w-3.5" /> Valider le paiement</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Fiche d'une facture d'achat (clic sur son numéro) */}
      <Dialog open={!!viewA} onOpenChange={o => { if (!o) setViewA(null); }}>
        <DialogContent className="sm:max-w-[560px] max-h-[94dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Facture d'achat {viewA?.numero}</DialogTitle></DialogHeader>
          {viewA && (() => {
            const tvaOn = fiscalOptions(entreprise.data).tva || viewA.montant_tva > 0;
            return (
              <div className="space-y-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-foreground">{fName(viewA.fournisseur_id)}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(viewA.date_facture)}{viewA.numero_fournisseur ? ` · réf. ${viewA.numero_fournisseur}` : ''}{viewA.date_echeance ? ` · échéance ${formatDate(viewA.date_echeance)}` : ''}
                    </div>
                  </div>
                  {statusBadge(viewA)}
                </div>
                <div className="rounded-lg border border-border divide-y divide-border">
                  {(viewA.articles || []).map((l, i) => (
                    <div key={i} className="flex justify-between gap-3 px-3 py-2">
                      <span className="min-w-0">{l.nom}<span className="block text-[11px] text-muted-foreground">{Number(l.quantite).toLocaleString('fr-FR')} × {fmt(l.prix_unitaire)}{tvaOn ? ` · TVA ${l.tva_pct ?? 0} %` : ''}</span></span>
                      <span className="shrink-0 font-semibold tabular-nums">{fmt(Number(l.quantite) * Number(l.prix_unitaire))}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-background border border-border p-3 space-y-1 tabular-nums">
                  {tvaOn && <div className="flex justify-between"><span>Total HT</span><b>{fmt(viewA.montant_ht)}</b></div>}
                  {tvaOn && <div className="flex justify-between"><span>TVA</span><b>{fmt(viewA.montant_tva)}</b></div>}
                  <div className="flex justify-between font-black border-t border-border pt-1"><span>{tvaOn ? 'Total TTC' : 'Total'}</span><span>{fmt(viewA.montant_ttc)}</span></div>
                  <div className="flex justify-between text-success"><span>Déjà payé</span><b>{fmt(viewA.montant_regle || 0)}</b></div>
                  <div className="flex justify-between text-destructive"><span>Reste à payer</span><b>{fmt(reste(viewA))}</b></div>
                </div>
                {viewA.notes && <p className="text-xs text-muted-foreground"><b>Notes :</b> {viewA.notes}</p>}
              </div>
            );
          })()}
          <DialogFooter>
            <button onClick={() => setViewA(null)} className={btnGhost}>Fermer</button>
            {viewA && reste(viewA) > 0 && <button onClick={() => { const a = viewA; setViewA(null); openPay(a); }} className={btnPrimary}><Wallet className="h-3.5 w-3.5" /> Payer</button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
