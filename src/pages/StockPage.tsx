import { useState } from 'react';
import { toast } from 'sonner';
import { Boxes, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Settings2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { RowActions } from '@/components/ux/RowActions';
import { Field, Panel, Empty, Kpi, Badge, inputCls, btnPrimary, btnGhost, chip } from '@/components/ux/kit';
import { useMouvementsStock } from '@/hooks/useModulesData';
import { useApp } from '@/context/AppContext';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import { checkDocDate, todayISO } from '@/lib/validation';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/formatDate';
import type { ProduitStock } from '@/types/modules';

type P = { id: string; nom: string; unite: string | null; prix: number; type: string | null } & ProduitStock;
type Kind = 'Entrée' | 'Sortie' | 'Inventaire';
const qfmt = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(n).replace(/\u202F/g, '\u00A0');

export default function StockPage() {
  const { produits, fmt } = useApp();
  const mouvements = useMouvementsStock();
  const [view, setView] = useState<'suivis' | 'alertes' | 'autres'>('suivis');
  const [mv, setMv] = useState<{ p: P; kind: Kind } | null>(null);
  const [form, setForm] = useState({ quantite: '', motif: '', date: todayISO() });
  const [cfg, setCfg] = useState<P | null>(null);
  const [cfgForm, setCfgForm] = useState({ suivi: true, min: '0' });
  const [saving, setSaving] = useState(false);

  const all = produits.data as unknown as P[];
  const suivis = all.filter(p => p.suivi_stock);
  const qty = (p: P) => Number(p.stock_qte || 0);
  const isLow = (p: P) => qty(p) <= Number(p.stock_min || 0);
  const alertes = suivis.filter(isLow);
  const valeur = suivis.reduce((s, p) => s + qty(p) * (Number(p.prix) || 0), 0);
  const list = view === 'suivis' ? suivis : view === 'alertes' ? alertes : all.filter(p => !p.suivi_stock && p.type !== 'Service');
  const pName = (id: string) => all.find(p => p.id === id)?.nom || '—';

  const openMv = (p: P, kind: Kind) => { setMv({ p, kind }); setForm({ quantite: '', motif: kind === 'Inventaire' ? 'Inventaire physique' : '', date: todayISO() }); };
  const openCfg = (p: P) => { setCfg(p); setCfgForm({ suivi: true, min: String(p.stock_min ?? 0) }); };

  const saveMv = async () => {
    if (!mv) return;
    clearFieldErrors();
    const q = Number(form.quantite.replace(',', '.'));
    const label = mv.kind === 'Inventaire' ? 'Quantité comptée' : 'Quantité';
    if (form.quantite.trim() === '' || !Number.isFinite(q) || (mv.kind === 'Inventaire' ? q < 0 : q <= 0)) return fieldError(label, mv.kind === 'Inventaire' ? 'Saisissez la quantité comptée (0 ou plus)' : 'La quantité doit être supérieure à 0');
    if (Number(q.toFixed(3)) !== q) return fieldError(label, 'Trois décimales au maximum');
    const dErr = checkDocDate(form.date, 'La date');
    if (dErr) return fieldError('Date', dErr);
    if (mv.kind === 'Sortie' && q > qty(mv.p)) return fieldError(label, `Stock insuffisant : ${qfmt(qty(mv.p))} ${mv.p.unite || ''} disponible(s)`);
    if (mv.kind !== 'Inventaire' && !form.motif.trim()) return fieldError('Motif', 'Indiquez le motif (ex. réception, casse, don, échantillon)');
    const delta = mv.kind === 'Inventaire' ? q - qty(mv.p) : q;
    if (mv.kind === 'Inventaire' && delta === 0) { toast.info('Aucun écart : le stock compté correspond au stock théorique'); setMv(null); return; }
    setSaving(true);
    try {
      await mouvements.add({ produit_id: mv.p.id, type: mv.kind, quantite: delta, motif: form.motif.trim(), date_mouvement: form.date });
      toast.success(mv.kind === 'Inventaire' ? `Inventaire enregistré (écart ${delta > 0 ? '+' : ''}${qfmt(delta)})` : `${mv.kind} de ${qfmt(q)} enregistrée`);
      setMv(null);
    } catch (e: unknown) { toast.error(errorMessage(e, 'Mouvement impossible')); }
    setSaving(false);
  };

  const saveCfg = async () => {
    if (!cfg) return;
    clearFieldErrors();
    const min = Number(cfgForm.min.replace(',', '.'));
    if (!Number.isFinite(min) || min < 0) return fieldError('Seuil d’alerte', 'Le seuil doit être 0 ou plus');
    setSaving(true);
    try {
      await produits.update(cfg.id, { suivi_stock: cfgForm.suivi, stock_min: min } as never);
      toast.success(cfgForm.suivi ? 'Suivi du stock activé' : 'Suivi du stock désactivé');
      setCfg(null);
    } catch (e: unknown) { toast.error(errorMessage(e, 'Enregistrement impossible')); }
    setSaving(false);
  };

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 lg:gap-3 mb-4">
        <Kpi label="Articles suivis en stock" value={suivis.length} />
        <Kpi label="Stock bas ou en rupture" value={alertes.length} tone={alertes.length ? 'danger' : 'default'} />
        <Kpi label="Valeur du stock (prix de vente)" value={fmt(valeur)} />
      </div>

      <Panel title="Stock" subtitle="Les factures font sortir le stock et les factures d'achat le font entrer, automatiquement, pour les articles suivis.">
        <div className="px-4 py-2 border-b border-border flex gap-2 overflow-x-auto no-scrollbar">
          <button className={chip(view === 'suivis')} onClick={() => setView('suivis')}>Suivis ({suivis.length})</button>
          <button className={chip(view === 'alertes')} onClick={() => setView('alertes')}>Alertes ({alertes.length})</button>
          <button className={chip(view === 'autres')} onClick={() => setView('autres')}>Non suivis ({all.filter(p => !p.suivi_stock && p.type !== 'Service').length})</button>
        </div>
        {list.length ? list.map(p => (
          <div key={p.id} className="px-4 py-3 border-b border-border flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2">
            <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-foreground sm:truncate">{p.nom}</span>
                {p.suivi_stock && (qty(p) <= 0 ? <Badge tone="danger">Rupture</Badge> : isLow(p) ? <Badge tone="warning">Stock bas</Badge> : <Badge tone="success">OK</Badge>)}
              </div>
              <div className="text-[11px] text-muted-foreground">{p.type} · seuil d’alerte {qfmt(Number(p.stock_min || 0))} {p.unite || ''}</div>
            </div>
            {p.suivi_stock && <div className="flex-1 sm:flex-none sm:text-right shrink-0 flex sm:block items-baseline gap-1"><div className="font-black text-base text-foreground">{qfmt(qty(p))}</div><div className="text-[10.5px] text-muted-foreground">{p.unite || 'unité(s)'}</div></div>}
            <RowActions subject={p.nom} actions={p.suivi_stock ? [
              { label: 'Entrée', icon: ArrowDownToLine, primary: true, onClick: () => openMv(p, 'Entrée') },
              { label: 'Sortie', icon: ArrowUpFromLine, onClick: () => openMv(p, 'Sortie') },
              { label: 'Inventaire', icon: ClipboardCheck, onClick: () => openMv(p, 'Inventaire') },
              { label: 'Réglages du stock', icon: Settings2, onClick: () => openCfg(p) },
            ] : [{ label: 'Suivre le stock', icon: Boxes, primary: true, onClick: () => openCfg(p) }]} />
          </div>
        )) : <Empty icon={<Boxes className="h-10 w-10" />} text={view === 'suivis' ? 'Aucun article suivi : choisissez « Non suivis » puis « Suivre le stock »' : view === 'alertes' ? 'Aucune alerte de stock' : 'Tous les articles sont suivis'} />}
      </Panel>

      <Panel title="Derniers mouvements">
        {mouvements.data.length ? mouvements.data.slice(0, 30).map(m => (
          <div key={m.id} className="px-4 py-2.5 border-b border-border flex items-center gap-3 text-sm">
            <span className={`font-black w-20 text-right shrink-0 ${m.quantite >= 0 ? 'text-success' : 'text-destructive'}`}>{m.quantite > 0 ? '+' : '−'}{qfmt(Math.abs(m.quantite))}</span>
            <div className="min-w-0 flex-1"><div className="font-semibold text-foreground truncate">{pName(m.produit_id)}</div>
              <div className="text-[11px] text-muted-foreground truncate">{m.type} · {m.motif || '—'}{m.reference ? ` · ${m.reference}` : ''}</div></div>
            <span className="text-[11px] text-muted-foreground shrink-0">{formatDate(m.date_mouvement)}</span>
          </div>
        )) : <Empty icon={<ClipboardCheck className="h-8 w-8" />} text={mouvements.isLoading ? 'Chargement…' : 'Aucun mouvement'} />}
      </Panel>

      <Dialog open={!!mv} onOpenChange={o => !o && setMv(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader><DialogTitle>{mv?.kind === 'Inventaire' ? 'Inventaire' : mv?.kind === 'Entrée' ? 'Entrée en stock' : 'Sortie de stock'} — {mv?.p.nom}</DialogTitle></DialogHeader>
          {mv && <div className="grid gap-3">
            <div className="bg-background rounded-lg p-3 text-sm flex justify-between"><span>Stock actuel</span><b>{qfmt(qty(mv.p))} {mv.p.unite || ''}</b></div>
            <Field label={mv.kind === 'Inventaire' ? 'Quantité comptée' : 'Quantité'}><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={form.quantite} onChange={e => setForm({ ...form, quantite: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Motif"><input className={inputCls} value={form.motif} placeholder={mv.kind === 'Entrée' ? 'Réception, retour…' : 'Casse, don…'} onChange={e => setForm({ ...form, motif: e.target.value })} /></Field>
              <Field label="Date"><input type="date" className={inputCls} max={todayISO()} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></Field>
            </div>
          </div>}
          <DialogFooter>
            <button className={btnGhost} onClick={() => setMv(null)}>Annuler</button>
            <button className={btnPrimary} onClick={saveMv} disabled={saving}>Enregistrer</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cfg} onOpenChange={o => !o && setCfg(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader><DialogTitle>Stock — {cfg?.nom}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={cfgForm.suivi} onChange={e => setCfgForm({ ...cfgForm, suivi: e.target.checked })} /> Suivre le stock de cet article
            </label>
            <Field label="Seuil d’alerte"><input type="number" min={0} step="any" inputMode="decimal" className={inputCls} value={cfgForm.min} onChange={e => setCfgForm({ ...cfgForm, min: e.target.value })} /></Field>
            <p className="text-[11px] text-muted-foreground">Pour saisir la quantité de départ, faites ensuite un « Inventaire ». Le nom de l'article doit être identique sur vos factures pour que le stock suive.</p>
          </div>
          <DialogFooter>
            <button className={btnGhost} onClick={() => setCfg(null)}>Annuler</button>
            <button className={btnPrimary} onClick={saveCfg} disabled={saving}>Enregistrer</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
