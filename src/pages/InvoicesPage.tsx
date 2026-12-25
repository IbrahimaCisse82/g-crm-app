import { useState, useEffect, useRef, useCallback } from 'react';
import { FileText, Share2, Pencil, CreditCard, Trash2, Download, Save, Eye, EyeOff } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { StatusBadge, PayBadge } from '@/components/StatusBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PaginationControls } from '@/components/PaginationControls';
import { DateFilter } from '@/components/DateFilter';
import { TableSkeleton } from '@/components/LoadingSkeleton';
import { usePagination } from '@/hooks/usePagination';
import { useDateFilter } from '@/hooks/useDateFilter';
import { useSortableTable } from '@/hooks/useSortableTable';
import { exportCsv } from '@/utils/exportCsv';
import { toast } from 'sonner';
import { useUrlSearch } from '@/hooks/useUrlSearch';
import { HelpTip } from '@/components/ux/HelpTip';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import { checkDocDate, maxDate, todayISO, lineError, echeanceParDefaut, stockShortage } from '@/lib/validation';
import { downloadPdf, type PdfData } from '@/utils/generatePdf';
import { PdfPreview } from '@/components/PdfPreview';
import { CompteChoix, compteDuPaiement } from '@/components/CompteChoix';
import { RowActions, type RowAction } from '@/components/ux/RowActions';

import { shareDocument } from '@/utils/shareDocument';
import { formatDate } from '@/lib/formatDate';
import type { ArticleLine } from '@/types';
import { PAYMENT_MODES } from '@/types';
import { computeDocumentTotals } from '@/lib/invoiceCalc';
import type { Json } from '@/integrations/supabase/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { usePayment } from '@/hooks/usePayment';
import { UpgradePrompt } from '@/components/UpgradePrompt';
import { useProGate } from '@/hooks/useProGate';
import { errorMessage } from '@/lib/errors';
import { useSignature } from '@/hooks/useSignature';
import { fiscalOptions, lignesFiscales } from '@/lib/fiscalOptions';
import { DocNumber, DocumentViewer } from '@/components/DocumentViewer';
import { useSearchParams } from 'react-router-dom';
import { ArticlePicker } from '@/components/ux/ArticlePicker';
import { activiteOf } from '@/lib/activite';
import { montantDu, penalitesPourPays, resolveCountry } from '@/lib/fiscal';

const defaultForm = {
  client_id: '',
  mode_paiement: 'Espèce',
  date_facture: new Date().toISOString().slice(0, 10),
  date_echeance: '',
  date_livraison: '',
  notes: '',
  retenue_source_pct: 0,
  conditions_paiement: '',
  penalites_retard: '',
};

export default function InvoicesPage() {
  const { factures, clients, produits, entreprise, journal, avoirs, comptes, cliName, fmt, createModalTrigger, subscription } = useApp();
  const [payCompte, setPayCompte] = useState('');
  const signature = useSignature();
  // Une facture émise qui a reçu un paiement ou un avoir ne se modifie plus : on la corrige par un avoir.
  const isLocked = (f: typeof factures.data[0]) => (f.montant_regle || 0) > 0 || avoirs.data.some(a => a.facture_id === f.id) || f.statut === 'Payée';
  const { limits: proLimits, requirePro, proGate } = useProGate();
  const triggerRef = useRef(createModalTrigger);
  const [search, setSearch] = useUrlSearch();
  const [statFilter, setStatFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  // Aperçu PDF ouvert par défaut sur grand écran seulement (sur téléphone il rallongeait le formulaire)
  // Champs avancés repliés : ouverts d'office s'ils sont déjà remplis
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1280);

  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [articles, setArticles] = useState<ArticleLine[]>([{ nom: '', quantite: 1, prix_unitaire: 0 }]);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; numero: string } | null>(null);
  const [payTarget, setPayTarget] = useState<typeof factures.data[0] | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('Espèce');
  const [saving, setSaving] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const enrichedData = factures.data.map(f => {
    if (f.statut === 'En attente' && f.date_echeance && f.date_echeance < today) {
      return { ...f, statut: 'En retard' };
    }
    return f;
  });

  let preFiltered = enrichedData;
  if (statFilter) preFiltered = preFiltered.filter(f => f.statut === statFilter);
  if (search) {
    const q = search.toLowerCase();
    preFiltered = preFiltered.filter(f => f.numero?.toLowerCase().includes(q) || cliName(f.client_id).toLowerCase().includes(q));
  }

  const { filtered: dateFiltered, month, setMonth, availableMonths } = useDateFilter(preFiltered, 'date_facture');
  const { sorted, toggleSort, sortIndicator } = useSortableTable(dateFiltered, 'date_facture');
  const pagination = usePagination(sorted);

  // Options fiscales de l'entreprise : sans TVA et/ou sans BRS → rien ne s'affiche ni ne se calcule
  // Régime TVA : celui figé sur la facture modifiée, sinon le réglage actuel de l'entreprise
  const foEnt = fiscalOptions(entreprise.data);
  const editedAvecTva = editId ? factures.data.find(f => f.id === editId)?.avec_tva : null;
  const fo = typeof editedAvecTva === 'boolean' && editedAvecTva !== foEnt.tva
    ? { ...foEnt, tva: editedAvecTva, taux: editedAvecTva ? Number(entreprise.data?.tva ?? 18) : 0 }
    : foEnt;
  const tva = fo.taux;
  // Calcul TVA par ligne (respecte le taux spécifique défini sur chaque article)
  const retenuePct = fo.brs ? Number(form.retenue_source_pct) || 0 : 0;
  // BRS : seules les prestations de services y sont soumises. Une ligne est une marchandise si elle
  // correspond à un article de type « Produit » ; une ligne libre ou un service est une prestation.
  const marquerServices = <T extends { nom: string }>(lines: T[]) => lines.map(l => {
    const p = produits.data.find(x => x.nom.trim().toLowerCase() === (l.nom || '').trim().toLowerCase());
    return { ...l, service: p ? p.type !== 'Produit' : true };
  });
  const { totalHT, totalTVA, totalTTC, montantRetenue, baseRetenue, netAPayer } = computeDocumentTotals(marquerServices(lignesFiscales(articles, fo)), tva, retenuePct);

  const openNew = useCallback(() => {
    setAdvancedOpen(false);
    // Free plan: limit invoices per month
    const now = new Date();
    const monthCount = factures.data.filter(f => {
      const d = new Date(f.date_facture);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
    if (monthCount >= subscription.limits.maxInvoicesPerMonth) {
      setShowUpgrade(true);
      return;
    }
    setEditId(null);
    setForm({
      ...defaultForm,
      conditions_paiement: entreprise.data?.conditions_paiement_defaut || '',
      penalites_retard: penalitesPourPays(entreprise.data?.penalites_retard_defaut, resolveCountry(entreprise.data)),
      date_echeance: echeanceParDefaut(defaultForm.date_facture, entreprise.data?.conditions_paiement_defaut) || '',
    });
    setArticles([{ nom: '', quantite: 1, prix_unitaire: 0 }]);
    setShowModal(true);
  }, [factures.data, subscription.limits.maxInvoicesPerMonth, entreprise.data]);

  const openEdit = (f: typeof factures.data[0]) => {
    if (isLocked(f)) { toast.error(`${f.numero} a déjà reçu un paiement ou un avoir : corrigez-la par un avoir.`); return; }
    setEditId(f.id);
    setAdvancedOpen(!!(f.date_livraison || f.conditions_paiement || f.notes));
    const arts = Array.isArray(f.articles) ? (f.articles as unknown as ArticleLine[]).map(a => ({
      nom: a.nom || '', quantite: a.quantite || 1, prix_unitaire: a.prix_unitaire || 0,
      tva_pct: typeof a.tva_pct === 'number' ? a.tva_pct : undefined,
    })) : [{ nom: '', quantite: 1, prix_unitaire: 0 }];
    setForm({
      client_id: f.client_id || '',
      mode_paiement: f.mode_paiement || 'Espèce',
      date_facture: f.date_facture,
      date_echeance: f.date_echeance || '',
      date_livraison: f.date_livraison || '',
      notes: f.notes || '',
      retenue_source_pct: Number(f.retenue_source_pct) || 0,
      conditions_paiement: f.conditions_paiement || entreprise.data?.conditions_paiement_defaut || '',
      penalites_retard: f.penalites_retard || entreprise.data?.penalites_retard_defaut || '',
    });
    setArticles(arts);
    setShowModal(true);
  };

  useEffect(() => {
    if (createModalTrigger > triggerRef.current) openNew();
    triggerRef.current = createModalTrigger;
  }, [createModalTrigger, openNew]);

  const addArticleLine = () => setArticles([...articles, { nom: '', quantite: 1, prix_unitaire: 0 }]);
  const removeArticleLine = (i: number) => setArticles(articles.filter((_, idx) => idx !== i));
  const updateArticle = (i: number, field: keyof ArticleLine, value: string | number | undefined) => {
    setArticles(articles.map((a, idx) => idx === i ? { ...a, [field]: value } : a));
  };
  const selectProduct = (i: number, produitId: string) => {
    const p = produits.data.find(x => x.id === produitId);
    if (p) setArticles(prev => prev.map((a, idx) => idx === i ? { ...a, nom: p.nom, prix_unitaire: p.prix } : a));
  };

  const save = async () => {
    clearFieldErrors();
    if (!form.client_id) { fieldError('Client', 'Choisissez le client'); return; }
    if (articles.every(a => !a.nom?.trim())) { fieldError('Désignation', 'Ajoutez au moins un article (désignation)'); return; }
    if (form.date_echeance && form.date_echeance < form.date_facture) { fieldError('Date échéance', "L'échéance doit être après la date de facture"); return; }
    const validArticles = articles.filter(a => a.nom);
    { const bad = validArticles.map(lineError).find(Boolean); if (bad) { fieldError(bad.startsWith('Le prix') ? 'Prix' : 'Qté', bad); return; } }
    // Stock : on ne facture pas plus que la quantité disponible des articles suivis
    {
      const stockErr = stockShortage(validArticles, produits.data as never, editId ? (factures.data.find(f => f.id === editId)?.articles as never) : []);
      if (stockErr) { fieldError('Désignation', stockErr); return; }
    }
    // Calcul unique (TVA par ligne, BRS, net à payer)
    const { totalHT: ht, totalTVA: tvaMontant, totalTTC: ttc, montantRetenue: retenue, netAPayer: net } =
      computeDocumentTotals(marquerServices(lignesFiscales(validArticles, fo)), tva, retenuePct);
    if (ttc <= 0) { fieldError('Prix HT', 'Le montant de la facture doit être supérieur à 0 : indiquez un prix'); return; }
    // Chronologie : une facture ne peut être ni future, ni antérieure à la dernière facture émise
    // (une ancienne facture datée par erreur dans le futur ne bloque pas les suivantes)
    const derniere = maxDate(factures.data.filter(f => f.id !== editId && f.date_facture <= todayISO()).map(f => f.date_facture));
    const dateErr = checkDocDate(form.date_facture, 'La date de facture', { notBefore: editId ? null : derniere, notBeforeReason: 'date de la dernière facture émise' });
    if (dateErr) { fieldError('Date facture', dateErr); return; }
    const extra = {
      retenue_source_pct: retenuePct,
      montant_retenue: retenue,
      net_a_payer: net,
      date_livraison: form.date_livraison || null,
      conditions_paiement: form.conditions_paiement || null,
      penalites_retard: form.penalites_retard || null,
    };
    setSaving(true);
    try {
      if (editId) {
        await factures.update(editId, { client_id: form.client_id, articles: validArticles as unknown as Json, montant_ht: ht, montant_tva: tvaMontant, montant_ttc: ttc, mode_paiement: form.mode_paiement, date_facture: form.date_facture, date_echeance: form.date_echeance || null, notes: form.notes || null, ...extra });
        toast.success('Facture modifiée');
      } else {
        // Numéro attribué par la base à l'insertion (numérotation continue, sans trou)
        const numero = '';
        await factures.add({ numero, client_id: form.client_id, articles: validArticles as unknown as Json, montant_ht: ht, montant_tva: tvaMontant, montant_ttc: ttc, montant_regle: 0, mode_paiement: form.mode_paiement, date_facture: form.date_facture, date_echeance: form.date_echeance || null, notes: form.notes || null, statut: 'En attente', ...extra });
        toast.success('Facture créée');
      }
      setShowModal(false);
    } catch (e: unknown) { toast.error(errorMessage(e, 'Erreur')); }
    setSaving(false);
  };

  // Helper pour construire les données PDF avec toutes les mentions DGI
  const pdfDataFor = (f: typeof factures.data[0]) => {
    const c = clients.data.find(x => x.id === f.client_id);
    return {
      type: 'facture' as const,
      avec_tva: f.avec_tva,
      numero: f.numero,
      date: f.date_facture,
      echeance: f.date_echeance,
      date_livraison: f.date_livraison,
      client: cliName(f.client_id),
      clientDetails: c ? {
        nom: `${c.prenom || ''} ${c.nom || ''}`.trim() || c.entreprise || '',
        ninea: c.ninea,
        adresse: c.adresse,
        telephone: c.telephone,
        email: c.email,
      } : null,
      articles: (f.articles as unknown as ArticleLine[]) || [],
      montant_ht: f.montant_ht,
      montant_tva: f.montant_tva,
      montant_ttc: f.montant_ttc,
      tva_pct: entreprise.data?.tva ?? 18,
      retenue_source_pct: Number(f.retenue_source_pct) || 0,
      montant_retenue: Number(f.montant_retenue) || 0,
      net_a_payer: f.net_a_payer ?? f.montant_ttc,
      // Modes réellement encaissés (ex. « Wave, Espèce »), sinon le mode prévu à l'émission
      mode_paiement: [...new Set(journal.data.filter(j => j.facture_id === f.id && j.type === 'Recette').map(j => j.mode_paiement).filter(Boolean))].join(', ') || f.mode_paiement,
      notes: f.notes,
      conditions_paiement: f.conditions_paiement,
      penalites_retard: f.penalites_retard,
      entreprise: entreprise.data ? { ...entreprise.data, signature_data_url: signature.dataUrl } : null,
    };
  };

  // Consultation d'une facture par simple clic sur son numéro (ou lien ?voir=<id>, ex. depuis le tableau de bord)
  const [viewId, setViewId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const v = params.get('voir');
    if (v && factures.data.some(f => f.id === v)) { setViewId(v); params.delete('voir'); setParams(params, { replace: true }); }
  }, [params, factures.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewed = factures.data.find(f => f.id === viewId) || null;

  // Données PDF en direct depuis le formulaire (prévisualisation temps réel)
  const livePdfData: PdfData = (() => {
    const c = clients.data.find(x => x.id === form.client_id);
    const editing = editId ? factures.data.find(f => f.id === editId) : null;
    return {
      avec_tva: fo.tva,
      type: 'facture',
      numero: editing?.numero || 'APERÇU',
      date: form.date_facture,
      echeance: form.date_echeance || null,
      date_livraison: form.date_livraison || null,
      client: c ? `${c.prenom || ''} ${c.nom || ''}`.trim() : '— Client —',
      clientDetails: c ? {
        nom: `${c.prenom || ''} ${c.nom || ''}`.trim() || c.entreprise || '',
        ninea: c.ninea,
        adresse: c.adresse,
        telephone: c.telephone,
        email: c.email,
      } : null,
      articles: articles.filter(a => a.nom),
      montant_ht: totalHT,
      montant_tva: totalTVA,
      montant_ttc: totalTTC,
      tva_pct: tva,
      retenue_source_pct: retenuePct,
      montant_retenue: montantRetenue,
      net_a_payer: netAPayer,
      mode_paiement: form.mode_paiement,
      notes: form.notes || null,
      conditions_paiement: form.conditions_paiement || null,
      penalites_retard: form.penalites_retard || null,
      entreprise: entreprise.data ? { ...entreprise.data, signature_data_url: signature.dataUrl } : null,
    };
  })();



  const del = async () => {
    if (!deleteTarget) return;
    const fac = factures.data.find(f => f.id === deleteTarget.id);
    if (fac?.statut === 'Payée') { toast.error('Impossible de supprimer une facture payée.'); setDeleteTarget(null); return; }
    try {
      await factures.remove(deleteTarget.id);
      toast.success('Facture supprimée');
    } catch (e: unknown) { toast.error(errorMessage(e, 'Erreur')); }
    setDeleteTarget(null);
  };

  const actionsFor = (f: typeof factures.data[0]): RowAction[] => [
    { label: 'Encaisser', icon: CreditCard, primary: true, onClick: () => openPayModal(f), hidden: !(f.statut === 'En attente' || f.statut === 'En retard' || f.statut === 'Partielle') || Math.round(montantDu(f) - (f.montant_regle || 0)) <= 0 },
    { label: 'Télécharger le PDF', icon: FileText, onClick: () => requirePro(proLimits.canExportPdf, 'Export PDF', () => downloadPdf(pdfDataFor(f))) },
    { label: 'Partager', icon: Share2, onClick: () => requirePro(proLimits.canExportPdf, 'Partage PDF', () => shareDocument({ type: 'facture', numero: f.numero, client: cliName(f.client_id), montant_ttc: f.montant_ttc, devise: entreprise.data?.devise, date: f.date_facture, pdfData: pdfDataFor(f) })) },
    { label: 'Modifier', icon: Pencil, onClick: () => openEdit(f), hidden: isLocked(f) },
    { label: 'Supprimer', icon: Trash2, destructive: true, onClick: () => setDeleteTarget({ id: f.id, numero: f.numero }), hidden: f.statut === 'Payée' || (f.montant_regle || 0) > 0 },
  ];

  const openPayModal = (f: typeof factures.data[0]) => {
    setPayTarget(f);
    setPayAmount(String(Math.max(0, Math.round(montantDu(f) - (f.montant_regle || 0)))));
    setPayMode(f.mode_paiement || 'Espèce');
    setPayCompte('');
  };

  // Raccourcis de l'accueil : ?nouveau=1 ouvre une facture vierge, ?encaisser=<id> ouvre l'encaissement
  useEffect(() => {
    if (factures.isLoading) return;
    if (params.get('nouveau') === '1') {
      params.delete('nouveau'); setParams(params, { replace: true });
      openNew();
      return;
    }
    const e = params.get('encaisser');
    if (e) {
      params.delete('encaisser'); setParams(params, { replace: true });
      const f = factures.data.find(x => x.id === e);
      if (f) openPayModal(f);
    }
  }, [params, factures.isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  const { submitPayment: processPayment } = usePayment();

  const submitPayment = async () => {
    if (!payTarget) return;
    const amount = Number(payAmount);
    clearFieldErrors();
    const reste = Math.max(0, Math.round(montantDu(payTarget) - (payTarget.montant_regle || 0)));
    if (!Number.isInteger(amount) || amount < 1) { fieldError('Montant du paiement', 'Saisissez un montant entier en FCFA (au moins 1)'); return; }
    if (amount > reste) { fieldError('Montant du paiement', `Il ne reste que ${fmt(reste)} à encaisser`); return; }
    const { compte, manquant } = compteDuPaiement(comptes.data, payMode, payCompte);
    if (manquant) { fieldError(payMode === 'Virement' || payMode === 'Chèque' ? 'Compte bancaire' : `Compte ${payMode}`, 'Choisissez le compte qui reçoit le paiement'); return; }
    setSaving(true);
    try {
      const result = await processPayment({ factureId: payTarget.id, amount, mode_paiement: payMode, compte });
      toast.success(`${result.isFullyPaid ? 'Facture entièrement payée' : `Paiement partiel de ${fmt(amount)} enregistré`}${result.recuNumero ? ` — reçu ${result.recuNumero} émis` : ''}`);
      setPayTarget(null);
    } catch (e: unknown) {
      // La fenêtre reste ouverte : l'utilisateur corrige le montant sans tout ressaisir
      toast.error(errorMessage(e, 'Erreur'));
    }
    setSaving(false);
  };

  const handleExport = () => {
    exportCsv('factures', ['N°', 'Client', 'Date', 'TTC', 'Réglé', 'Reste', 'Statut', 'Paiement'],
      dateFiltered.map(f => [f.numero, cliName(f.client_id), f.date_facture, String(f.montant_ttc), String(f.montant_regle), String(montantDu(f) - f.montant_regle), f.statut, f.mode_paiement || '']));
    toast.success('Export CSV téléchargé');
  };

  const thClass = "px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-left border-b border-border bg-background cursor-pointer hover:text-primary transition-colors select-none";

  return (
    <div>
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
        <div className="px-4 py-3 border-b border-border">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-extrabold text-sm text-foreground">Factures ({dateFiltered.length})</h3>
            <button onClick={openNew} className="gradient-primary text-primary-foreground border-none py-1.5 px-3 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all lg:hidden">＋ Nouvelle</button>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <input className="bg-background border-[1.5px] border-border rounded-lg py-1.5 px-2.5 text-xs text-foreground outline-none order-1 sm:order-none basis-[calc(100%-3rem)] sm:basis-auto flex-1 min-w-0 sm:min-w-[140px] sm:max-w-[240px] font-sans placeholder:text-muted-foreground focus:border-primary focus:ring-[3px] focus:ring-primary/10" placeholder="N°, client..." value={search} onChange={e => setSearch(e.target.value)} />
            <select className="bg-background border-[1.5px] border-border rounded-lg py-1.5 px-2 text-xs text-foreground outline-none font-sans order-3 sm:order-none flex-1 min-w-0 sm:flex-none" value={statFilter} onChange={e => setStatFilter(e.target.value)}>
              <option value="">Tous statuts</option>
              <option>Payée</option>
              <option>Partielle</option>
              <option>En attente</option>
              <option>En retard</option>
              <option>Annulée</option>
            </select>
            <DateFilter month={month} setMonth={setMonth} availableMonths={availableMonths} className="order-3 sm:order-none" />
            <button onClick={handleExport} className="order-2 sm:order-none shrink-0 bg-background border-[1.5px] border-border text-muted-foreground py-1.5 px-2.5 rounded-lg text-xs font-bold hover:border-primary hover:text-primary transition-all" title="Exporter CSV"><Download className="h-3.5 w-3.5" /></button>
            <button onClick={openNew} className="gradient-primary text-primary-foreground border-none py-1.5 px-3 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all hidden lg:inline-flex">＋ Nouvelle</button>
          </div>
        </div>
        {/* Mobile card view */}
        <div className="xl:hidden">
          {factures.isLoading ? <TableSkeleton rows={5} cols={3} /> : (
            pagination.items.length ? pagination.items.map(f => (
              <div key={f.id} className="px-4 py-3 border-b border-border">
                <div className="flex items-center justify-between mb-1">
                  <DocNumber numero={f.numero} onOpen={() => setViewId(f.id)} className="text-sm" />
                  <StatusBadge status={f.statut} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[11px] text-muted-foreground truncate min-w-0">{cliName(f.client_id)} · {formatDate(f.date_facture)}</div>
                  <span className="font-bold text-sm text-foreground shrink-0">{fmt(f.montant_ttc)}</span>
                </div>
                {f.montant_regle > 0 && f.statut !== 'Payée' && (
                  <div className="text-[11px] text-muted-foreground text-right mt-0.5">Réglé {fmt(f.montant_regle)} · <span className="text-destructive font-semibold">Reste {fmt(montantDu(f) - f.montant_regle)}</span></div>
                )}
                <div className="mt-2.5"><RowActions actions={actionsFor(f)} subject={`la facture ${f.numero}`} /></div>
              </div>
            )) : (
              <div className="text-center py-10 text-muted-foreground">
                <FileText className="h-10 w-10 mx-auto opacity-30 mb-2" />
                <div className="text-sm">Aucune facture</div>
              </div>
            )
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden xl:block overflow-x-auto">
          {factures.isLoading ? <TableSkeleton rows={5} cols={9} /> : (
            <table className="w-full border-collapse min-w-[700px]">
              <thead>
                <tr>
                  <th className={thClass} onClick={() => toggleSort('numero')}>N°{sortIndicator('numero')}</th>
                  <th className={thClass}>Client</th>
                  <th className={thClass} onClick={() => toggleSort('montant_ttc')}>TTC{sortIndicator('montant_ttc')}</th>
                  <th className={`${thClass} hidden 2xl:table-cell`} onClick={() => toggleSort('montant_regle')}>Réglé{sortIndicator('montant_regle')}</th>
                  <th className={thClass}>Reste</th>
                  <th className={`${thClass} hidden 2xl:table-cell`}>Paiement</th>
                  <th className={thClass} onClick={() => toggleSort('date_facture')}>Date{sortIndicator('date_facture')}</th>
                  <th className={thClass} onClick={() => toggleSort('statut')}>Statut{sortIndicator('statut')}</th>
                  <th className="px-3.5 py-2.5 text-[10.5px] font-bold text-muted-foreground uppercase tracking-wider text-left border-b border-border bg-background">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagination.items.length ? pagination.items.map(f => (
                  <tr key={f.id} className="hover:bg-background transition-colors">
                    <td className="px-3.5 py-3 text-sm border-b border-border"><DocNumber numero={f.numero} onOpen={() => setViewId(f.id)} /></td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border cell-wrap" title={cliName(f.client_id)}>{cliName(f.client_id)}</td>
                    <td className="px-3.5 py-3 text-sm font-bold text-foreground border-b border-border">{fmt(f.montant_ttc)}</td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border hidden 2xl:table-cell">{fmt(f.montant_regle)}</td>
                    <td className="px-3.5 py-3 text-sm font-bold border-b border-border">
                      <span className={montantDu(f) - f.montant_regle > 0 ? 'text-destructive' : 'text-success'}>{fmt(montantDu(f) - f.montant_regle)}</span>
                    </td>
                    <td className="px-3.5 py-3 text-sm border-b border-border hidden 2xl:table-cell"><PayBadge mode={f.mode_paiement || ''} /></td>
                    <td className="px-3.5 py-3 text-sm text-foreground border-b border-border">{formatDate(f.date_facture)}</td>
                    <td className="px-3.5 py-3 text-sm border-b border-border"><StatusBadge status={f.statut} /></td>
                    <td className="px-3.5 py-3 text-sm border-b border-border">
                      <RowActions compact actions={actionsFor(f)} subject={`la facture ${f.numero}`} />
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={9} className="text-center py-10 text-muted-foreground">
                    <FileText className="h-10 w-10 mx-auto opacity-30 mb-2" />
                    <div className="text-sm">Aucune facture</div>
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        <PaginationControls {...pagination} />
      </div>

      <UpgradePrompt open={showUpgrade} onClose={() => setShowUpgrade(false)} feature={`Plus de ${subscription.limits.maxInvoicesPerMonth} factures/mois`} />
      <ConfirmDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)} title={`Supprimer la facture ${deleteTarget?.numero} ?`} description="La facture n'a reçu ni paiement ni avoir : elle sera archivée (récupérable dans « Archives & Données »)." onConfirm={del} confirmLabel="Supprimer" />

      {/* Payment modal */}
      <Dialog open={!!payTarget} onOpenChange={(open) => { if (!open) setPayTarget(null); }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>💳 Paiement — {payTarget?.numero}</DialogTitle>
          </DialogHeader>
          {payTarget && (
            <div>
              <div className="bg-background border border-border rounded-lg p-3 mb-4">
                <div className="flex justify-between text-xs mb-1"><span>Total TTC</span><span className="font-bold">{fmt(payTarget.montant_ttc)}</span></div>
                {montantDu(payTarget) < payTarget.montant_ttc && (
                  <>
                    <div className="flex justify-between text-xs mb-1 text-amber-600"><span>Retenue à la source ({Number(payTarget.retenue_source_pct) || 0}%)</span><span className="font-bold">− {fmt(payTarget.montant_ttc - montantDu(payTarget))}</span></div>
                    <div className="flex justify-between text-xs mb-1"><span className="inline-flex items-center gap-1">Net à payer <HelpTip term="net" /></span><span className="font-bold">{fmt(montantDu(payTarget))}</span></div>
                  </>
                )}
                <div className="flex justify-between text-xs mb-1"><span>Déjà réglé</span><span className="font-bold text-success">{fmt(payTarget.montant_regle)}</span></div>
                <div className="flex justify-between text-sm font-black border-t border-border pt-1.5 mt-1.5"><span>Reste à payer</span><span className="text-destructive">{fmt(montantDu(payTarget) - (payTarget.montant_regle || 0))}</span></div>
              </div>
              <div className="flex flex-col gap-1.5 mb-3">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Montant du paiement *</label>
                <input type="number" min="1" max={montantDu(payTarget) - (payTarget.montant_regle || 0)} className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={payAmount} onChange={e => setPayAmount(e.target.value)} inputMode="numeric" aria-describedby="pay-amount-lisible" />
                {/* Le montant saisi, écrit avec ses espaces : 242 800 se relit mieux que 242800 */}
                <span id="pay-amount-lisible" className="text-xs text-muted-foreground" aria-live="polite">
                  {Number(payAmount) > 0 ? <>Soit <strong className="text-foreground tabular-nums">{fmt(Number(payAmount))}</strong></> : '\u00A0'}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Mode de paiement</label>
                <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={payMode} onChange={e => { setPayMode(e.target.value); setPayCompte(''); }}>
                  {PAYMENT_MODES.map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="mt-3 empty:hidden"><CompteChoix comptes={comptes.data} mode={payMode} value={payCompte} onChange={setPayCompte} id="facture-compte" /></div>
            </div>
          )}
          <DialogFooter>
            <button onClick={() => setPayTarget(null)} className="bg-card border-[1.5px] border-border text-muted-foreground py-2 px-4 rounded-lg text-xs font-bold hover:bg-background transition-all">Annuler</button>
            <button onClick={submitPayment} disabled={saving} className="gradient-primary text-primary-foreground border-none py-2 px-4 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all disabled:opacity-60">
              {saving ? '⏳...' : '✅ Valider le paiement'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create/Edit modal */}
      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className={`${showPreview ? 'sm:max-w-[1120px]' : 'sm:max-w-[640px]'} max-h-[90vh] overflow-y-auto`}>
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>{editId ? 'Modifier Facture' : 'Nouvelle Facture'}</span>
              <button
                type="button"
                onClick={() => setShowPreview(v => !v)}
                className="bg-card border-[1.5px] border-border text-muted-foreground py-1.5 px-3 rounded-lg text-[11px] font-bold hover:border-primary hover:text-primary transition-all flex items-center gap-1.5"
              >
                {showPreview ? <><EyeOff className="h-3.5 w-3.5" /> Masquer l'aperçu</> : <><Eye className="h-3.5 w-3.5" /> Aperçu PDF</>}
              </button>
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col lg:flex-row gap-5 items-start">
            <div className="flex-1 min-w-0 w-full">

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 mb-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Client *</label>
                <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })}>
                  <option value="">— Sélectionner —</option>
                  {clients.data.map(c => <option key={c.id} value={c.id}>{c.prenom} {c.nom}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Mode de paiement</label>
                <select className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.mode_paiement} onChange={e => setForm({ ...form, mode_paiement: e.target.value })}>
                  {PAYMENT_MODES.map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Date facture</label>
                <input type="date" className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.date_facture} onChange={e => setForm({ ...form, date_facture: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Date échéance <HelpTip term="echeance" /></label>
                <input type="date" className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.date_echeance} onChange={e => setForm({ ...form, date_echeance: e.target.value })} />
              </div>
            </div>
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider min-w-0">Articles {fo.tva && <span className="hidden sm:inline">(TVA modifiable par ligne)</span>}</label>
                <button type="button" onClick={addArticleLine} className="text-sm lg:text-xs text-primary font-bold hover:underline shrink-0 py-2 px-1">＋ Ajouter</button>
              </div>
              {articles.map((a, i) => {
                const lineRate = a.tva_pct ?? tva;
                return (
                <div key={i} className="mb-2 rounded-lg border border-border p-2.5 lg:border-0 lg:p-0 flex flex-col lg:flex-row lg:flex-wrap gap-2 lg:items-end">
                  {/* À côté de l'aperçu PDF, la désignation prend toute la ligne pour rester lisible */}
                  <div className={`${showPreview ? 'lg:basis-full' : 'lg:flex-1'} min-w-0`}>
                    <ArticlePicker value={a.nom} onChange={v => updateArticle(i, 'nom', v)} onPick={p => selectProduct(i, p.id)}
                      items={produits.data as never} fmt={fmt}
                      placeholder={activiteOf(entreprise.data) === 'produits' ? 'Produit : tapez pour chercher…' : activiteOf(entreprise.data) === 'services' ? 'Prestation : tapez pour chercher…' : 'Produit ou prestation : tapez pour chercher…'} />
                  </div>
                  <div className={`grid ${fo.tva ? 'grid-cols-[4.5rem_minmax(0,1fr)_6rem]' : 'grid-cols-[4.5rem_minmax(0,1fr)]'} lg:flex gap-2 items-end`}>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-muted-foreground lg:hidden">Qté</span>
                      <input type="number" inputMode="numeric" min="1" aria-label="Qté" className="bg-background border-[1.5px] border-border rounded-lg py-2 px-2.5 text-xs text-foreground outline-none font-sans focus:border-primary w-full lg:w-14" placeholder="Qté" value={a.quantite} onChange={e => updateArticle(i, 'quantite', Number(e.target.value))} />
                    </label>
                    <label className="flex flex-col gap-1 min-w-0">
                      <span className="text-[11px] text-muted-foreground lg:hidden">{fo.tva ? 'Prix HT' : 'Prix unitaire'}</span>
                      <input type="number" inputMode="decimal" min="0" aria-label="Prix HT" className="bg-background border-[1.5px] border-border rounded-lg py-2 px-2.5 text-xs text-foreground outline-none font-sans focus:border-primary w-full lg:w-24" placeholder="Prix HT" value={a.prix_unitaire} onChange={e => updateArticle(i, 'prix_unitaire', Number(e.target.value))} />
                    </label>
                    {fo.tva && (
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-muted-foreground lg:hidden">TVA</span>
                      <select
                        className="bg-background border-[1.5px] border-border rounded-lg py-2 px-1.5 text-xs text-foreground outline-none font-sans focus:border-primary w-full lg:w-20"
                        aria-label="TVA de la ligne"
                        title="TVA de la ligne"
                        value={a.tva_pct ?? ''}
                        onChange={e => updateArticle(i, 'tva_pct', e.target.value === '' ? undefined : Number(e.target.value))}
                      >
                        <option value="">{tva} %</option>
                        <option value="0">0 %</option>
                        <option value="10">10 %</option>
                        <option value="18">18 %</option>
                      </select>
                    </label>
                    )}
                  </div>
                  <div className="flex items-center justify-between lg:justify-end lg:ml-auto gap-2">
                    <span className="text-sm lg:text-xs font-bold text-foreground lg:w-24 text-right">{fmt(a.quantite * a.prix_unitaire)} {fo.tva && <span className="text-[11px] lg:text-[9px] font-normal text-muted-foreground">HT</span>}</span>
                    {articles.length > 1 && <button type="button" onClick={() => removeArticleLine(i)} aria-label="Retirer la ligne" className="text-destructive text-sm w-10 h-10 lg:w-auto lg:h-auto lg:px-1 rounded-lg border border-border lg:border-0">✕</button>}
                  </div>
                </div>
                );
              })}
            </div>
            <div className="bg-background border border-border rounded-lg p-3 mb-3.5">
              {fo.tva && <div className="flex justify-between text-xs mb-1"><span className="inline-flex items-center gap-1">Total HT <HelpTip term="ht" /></span><span className="font-bold">{fmt(totalHT)}</span></div>}
              {fo.tva && <div className="flex justify-between text-xs mb-1"><span>Total TVA</span><span className="font-bold">{fmt(totalTVA)}</span></div>}
              <div className="flex justify-between text-sm font-black border-t border-border pt-1.5 mt-1.5"><span className="inline-flex items-center gap-1">{fo.tva ? <>Total TTC <HelpTip term="ttc" /></> : 'Total'}</span><span className="text-primary">{fmt(totalTTC)}</span></div>
              {retenuePct > 0 && (
                <>
                  <div className="flex justify-between text-xs mt-1.5 text-amber-700 dark:text-amber-400"><span>Retenue à la source ({retenuePct}%{baseRetenue !== totalHT ? ` sur ${fmt(baseRetenue)} de prestations` : ''})</span><span className="font-bold shrink-0">− {fmt(montantRetenue)}</span></div>
                  <div className="flex justify-between text-sm font-black border-t border-success pt-1.5 mt-1.5 text-success"><span className="inline-flex items-center gap-1">Net à payer <HelpTip term="net" /></span><span>{fmt(netAPayer)}</span></div>
                </>
              )}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 mb-3.5">
              {fo.brs && (
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Retenue à la source (BRS, %) <HelpTip term="brs" /></label>
                <select
                  className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full"
                  value={form.retenue_source_pct}
                  onChange={e => setForm({ ...form, retenue_source_pct: Number(e.target.value) })}
                >
                  <option value="0">Aucune</option>
                  <option value="5">5% (BRS — prestations)</option>
                  <option value="10">10%</option>
                </select>
              </div>
              )}
            <details
              className="group mt-1 rounded-xl border border-border bg-background/50 open:bg-transparent"
              open={advancedOpen}
              onToggle={e => setAdvancedOpen((e.currentTarget as HTMLDetailsElement).open)}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-3 text-sm font-bold text-foreground select-none">
                <span>Options : livraison, conditions, pénalités, notes</span>
                <span className="text-muted-foreground text-xs font-semibold group-open:hidden">Afficher</span>
                <span className="text-muted-foreground text-xs font-semibold hidden group-open:inline">Masquer</span>
              </summary>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 px-3.5 pb-3.5">
                <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Date de livraison</label>
                <input type="date" className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.date_livraison} onChange={e => setForm({ ...form, date_livraison: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Conditions de paiement</label>
                <input className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary w-full" value={form.conditions_paiement} onChange={e => setForm({ ...form, conditions_paiement: e.target.value })} placeholder="Ex: 30 jours fin de mois" />
              </div>
              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Pénalités de retard <HelpTip term="penalites" /></label>
                <textarea className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans resize-y min-h-[50px] focus:border-primary w-full" value={form.penalites_retard} onChange={e => setForm({ ...form, penalites_retard: e.target.value })} maxLength={400} />
              </div>
                <div className="lg:col-span-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Notes</label>
              <textarea className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans resize-y min-h-[60px] focus:border-primary w-full" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} maxLength={500} />
            </div>
                </div>
              </div>
            </details>
            </div>
            </div>

            {showPreview && (
              <div className="min-w-0 w-full lg:w-[46%] lg:shrink-0">
                <div className="lg:sticky lg:top-0">
                  <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Aperçu PDF (temps réel)</div>
                  <PdfPreview data={livePdfData} />
                  <p className="text-[10px] text-muted-foreground mt-2">Mentions légales (livraison, conditions de paiement{fo.brs ? ', BRS' : ''}) mises à jour automatiquement.</p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <button onClick={() => setShowModal(false)} className="bg-card border-[1.5px] border-border text-muted-foreground py-2 px-4 rounded-lg text-xs font-bold hover:bg-background transition-all">Annuler</button>
            <button onClick={save} disabled={saving} className="gradient-primary text-primary-foreground border-none py-2 px-4 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all disabled:opacity-60 flex items-center gap-1.5">
              {saving ? 'Enregistrement...' : <><Save className="h-3.5 w-3.5" /> Enregistrer</>}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {proGate}

      <DocumentViewer data={viewed ? pdfDataFor(viewed) : null} onClose={() => setViewId(null)} />
    </div>
  );
}
