import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Panel, Kpi, inputCls, btnGhost, chip } from '@/components/ux/kit';
import { useFacturesAchat, useFournisseurs } from '@/hooks/useModulesData';
import { useApp } from '@/context/AppContext';
import { computeDocumentTotals } from '@/lib/invoiceCalc';
import { montantDu } from '@/lib/fiscal';
import { todayISO } from '@/lib/validation';
import { exportCsv } from '@/utils/exportCsv';
import { fiscalOptions } from '@/lib/fiscalOptions';
import type { ArticleLine } from '@/types';

type Mode = 'mois' | 'trimestre' | 'annee';
const DAY = 86_400_000;

/** Bornes [début, fin] de la période choisie. */
function bounds(mode: Mode, ref: string): [string, string, string] {
  const [y, m] = ref.split('-').map(Number);
  if (mode === 'annee') return [`${y}-01-01`, `${y}-12-31`, `Année ${y}`];
  if (mode === 'trimestre') {
    const q = Math.floor((m - 1) / 3); const sm = q * 3 + 1; const em = sm + 2;
    const last = new Date(Date.UTC(y, em, 0)).getUTCDate();
    return [`${y}-${String(sm).padStart(2, '0')}-01`, `${y}-${String(em).padStart(2, '0')}-${last}`, `T${q + 1} ${y}`];
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return [`${ref}-01`, `${ref}-${last}`, label.charAt(0).toUpperCase() + label.slice(1)];
}

export default function RapportsPage() {
  const { factures, avoirs, clients, produits, fmt, entreprise } = useApp();
  const achats = useFacturesAchat();
  const fournisseurs = useFournisseurs();
  const [mode, setMode] = useState<Mode>('mois');
  const [ref, setRef] = useState(todayISO().slice(0, 7));
  const [from, to, label] = bounds(mode, ref);
  const inP = (d?: string | null) => !!d && d >= from && d <= to;
  const fo = fiscalOptions(entreprise.data);
  const defTva = fo.taux;

  const r = useMemo(() => {
    const fac = factures.data.filter(f => inP(f.date_facture) && f.statut !== 'Annulée');
    const avo = avoirs.data.filter(a => inP(a.date_avoir));
    const ach = achats.data.filter(a => inP(a.date_facture));
    const byRate = new Map<number, { base: number; tva: number; baseAv: number; tvaAv: number }>();
    const add = (lines: ArticleLine[], k: 'v' | 'a') => computeDocumentTotals(lines, defTva).tvaParTaux.forEach(g => {
      const e = byRate.get(g.rate) || { base: 0, tva: 0, baseAv: 0, tvaAv: 0 };
      if (k === 'v') { e.base += g.base; e.tva += g.tva; } else { e.baseAv += g.base; e.tvaAv += g.tva; }
      byRate.set(g.rate, e);
    });
    fac.forEach(f => add((f.articles as unknown as ArticleLine[]) || [], 'v'));
    avo.forEach(a => add((a.articles as unknown as ArticleLine[]) || [], 'a'));
    const tvaCollectee = fac.reduce((s, f) => s + Number(f.montant_tva || 0), 0);
    const tvaAvoirs = avo.reduce((s, a) => s + Number(a.montant_tva || 0), 0);
    const tvaDeductible = ach.reduce((s, a) => s + Number(a.montant_tva || 0), 0);
    const caHT = fac.reduce((s, f) => s + Number(f.montant_ht || 0), 0) - avo.reduce((s, a) => s + Number(a.montant_ht || 0), 0);
    const brs = fac.reduce((s, f) => s + Number(f.montant_retenue || 0), 0);
    const parClient = new Map<string, number>();
    fac.forEach(f => parClient.set(f.client_id, (parClient.get(f.client_id) || 0) + Number(f.montant_ht || 0)));
    avo.forEach(a => parClient.set(a.client_id, (parClient.get(a.client_id) || 0) - Number(a.montant_ht || 0)));
    const parProduit = new Map<string, { qte: number; ht: number }>();
    fac.forEach(f => ((f.articles as unknown as ArticleLine[]) || []).forEach(l => {
      const e = parProduit.get(l.nom) || { qte: 0, ht: 0 }; e.qte += Number(l.quantite) || 0; e.ht += (Number(l.quantite) || 0) * (Number(l.prix_unitaire) || 0); parProduit.set(l.nom, e);
    }));
    return { fac, avo, ach, byRate, tvaCollectee, tvaAvoirs, tvaDeductible, caHT, brs, parClient, parProduit };
  }, [factures.data, avoirs.data, achats.data, from, to, defTva]); // eslint-disable-line react-hooks/exhaustive-deps

  const tvaNette = r.tvaCollectee - r.tvaAvoirs - r.tvaDeductible;
  const today = todayISO();
  const age = (d: string) => Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / DAY);
  const buckets = (items: { ech: string; reste: number }[]) => {
    const b = { nonEchu: 0, b30: 0, b60: 0, b90: 0, plus: 0 };
    items.forEach(i => { const a = age(i.ech); if (a <= 0) b.nonEchu += i.reste; else if (a <= 30) b.b30 += i.reste; else if (a <= 60) b.b60 += i.reste; else if (a <= 90) b.b90 += i.reste; else b.plus += i.reste; });
    return b;
  };
  const creances = buckets(factures.data.map(f => ({ ech: f.date_echeance || f.date_facture, reste: Math.max(0, Math.round(montantDu(f) - (f.montant_regle || 0))) })).filter(x => x.reste > 0));
  const dettes = buckets(achats.data.map(a => ({ ech: a.date_echeance || a.date_facture, reste: Math.max(0, a.montant_ttc - (a.montant_regle || 0)) })).filter(x => x.reste > 0));
  const cliName = (id: string) => { const c = clients.data.find(x => x.id === id); return c ? `${c.prenom || ''} ${c.nom || ''}`.trim() : '—'; };
  const fName = (id: string) => fournisseurs.data.find(f => f.id === id)?.nom || '—';

  const exportTva = () => {
    exportCsv(`tva-${label.replace(/\s/g, '-')}`, ['Taux', 'Base HT ventes', 'TVA collectée', 'Base HT avoirs', 'TVA sur avoirs'],
      [...r.byRate.entries()].sort((a, b) => b[0] - a[0]).map(([rate, e]) => [`${rate} %`, String(Math.round(e.base)), String(Math.round(e.tva)), String(Math.round(e.baseAv)), String(Math.round(e.tvaAv))])
        .concat([['Total', '', String(r.tvaCollectee), '', String(r.tvaAvoirs)], ['TVA déductible (achats)', '', String(r.tvaDeductible), '', ''], ['TVA nette à reverser', '', String(tvaNette), '', '']]));
    toast.success('Récapitulatif TVA exporté');
  };

  /** Écritures comptables SYSCOHADA (journal des ventes VT et des achats AC). */
  const exportSyscohada = () => {
    const rows: string[][] = [];
    const typeOf = (nom: string) => produits.data.find(p => p.nom === nom)?.type === 'Service' ? '706' : '701';
    const push = (date: string, j: string, piece: string, compte: string, lib: string, d: number, c: number) =>
      rows.push([date, j, piece, compte, lib, d ? String(Math.round(d)) : '', c ? String(Math.round(c)) : '']);
    r.fac.forEach(f => {
      const lib = `Facture ${f.numero} — ${cliName(f.client_id)}`;
      push(f.date_facture, 'VT', f.numero, '411', lib, Number(f.montant_ttc), 0);
      const parCompte = new Map<string, number>();
      ((f.articles as unknown as ArticleLine[]) || []).forEach(l => parCompte.set(typeOf(l.nom), (parCompte.get(typeOf(l.nom)) || 0) + (Number(l.quantite) || 0) * (Number(l.prix_unitaire) || 0)));
      const totalLignes = [...parCompte.values()].reduce((s, v) => s + v, 0) || 1;
      [...parCompte.entries()].forEach(([cpt, v]) => push(f.date_facture, 'VT', f.numero, cpt, lib, 0, Number(f.montant_ht) * v / totalLignes));
      if (Number(f.montant_tva)) push(f.date_facture, 'VT', f.numero, '4431', `TVA facturée ${f.numero}`, 0, Number(f.montant_tva));
    });
    r.avo.forEach(a => {
      const lib = `Avoir ${a.numero} — ${cliName(a.client_id)}`;
      push(a.date_avoir, 'VT', a.numero, '701', lib, Number(a.montant_ht), 0);
      if (Number(a.montant_tva)) push(a.date_avoir, 'VT', a.numero, '4431', `TVA sur avoir ${a.numero}`, Number(a.montant_tva), 0);
      push(a.date_avoir, 'VT', a.numero, '411', lib, 0, Number(a.montant_ttc));
    });
    r.ach.forEach(a => {
      const lib = `Achat ${a.numero}${a.numero_fournisseur ? ` (${a.numero_fournisseur})` : ''} — ${fName(a.fournisseur_id)}`;
      // Entreprise non assujettie : la TVA payée n'est pas récupérable, elle fait partie du coût d'achat
      if (!fo.tva) { push(a.date_facture, 'AC', a.numero || '', '601', lib, a.montant_ttc, 0); push(a.date_facture, 'AC', a.numero || '', '401', lib, 0, a.montant_ttc); return; }
      push(a.date_facture, 'AC', a.numero || '', '601', lib, a.montant_ht, 0);
      if (a.montant_tva) push(a.date_facture, 'AC', a.numero || '', '4452', `TVA récupérable ${a.numero}`, a.montant_tva, 0);
      push(a.date_facture, 'AC', a.numero || '', '401', lib, 0, a.montant_ttc);
    });
    if (!rows.length) return toast.info('Aucune écriture sur la période');
    exportCsv(`ecritures-syscohada-${label.replace(/\s/g, '-')}`, ['Date', 'Journal', 'Pièce', 'Compte', 'Libellé', 'Débit', 'Crédit'], rows);
    toast.success(`${rows.length} écritures exportées (SYSCOHADA)`);
  };

  const top = <T,>(m: Map<string, T>, val: (v: T) => number) => [...m.entries()].sort((a, b) => val(b[1]) - val(a[1])).slice(0, 8);
  const Line = ({ l, v, strong, sub, indent }: { l: string; v: string; strong?: boolean; sub?: string; indent?: boolean }) => (
    <div className={`flex justify-between items-start gap-3 px-4 py-2 border-b border-border text-sm ${strong ? 'font-black' : ''} ${indent ? 'pl-8 text-muted-foreground' : ''}`}>
      <span className="min-w-0">{l}{sub && <span className="block text-[11px] text-muted-foreground font-normal">{sub}</span>}</span>
      <span className="shrink-0 tabular-nums">{v}</span>
    </div>);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {(['mois', 'trimestre', 'annee'] as Mode[]).map(m => <button key={m} className={chip(mode === m)} onClick={() => setMode(m)}>{m === 'mois' ? 'Mois' : m === 'trimestre' ? 'Trimestre' : 'Année'}</button>)}
        <input type="month" aria-label="Période" className={`${inputCls} py-1.5 text-xs w-auto`} value={ref} max={todayISO().slice(0, 7)} onChange={e => e.target.value && setRef(e.target.value)} />
        <span className="text-sm font-bold text-foreground">{label}</span>
        <span className="flex-1" />
        {fo.tva && <button className={btnGhost} onClick={exportTva}><Download className="h-3.5 w-3.5" /> TVA (CSV)</button>}
        <button className={btnGhost} onClick={exportSyscohada}><FileSpreadsheet className="h-3.5 w-3.5" /> Écritures SYSCOHADA</button>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 lg:gap-3 mb-4">
        <Kpi label={fo.tva ? "Chiffre d'affaires HT (net des avoirs)" : "Chiffre d'affaires (net des avoirs)"} value={fmt(r.caHT)} />
        {fo.tva && <Kpi label="TVA nette à reverser" value={fmt(tvaNette)} tone={tvaNette > 0 ? 'danger' : 'success'} hint={tvaNette < 0 ? 'Crédit de TVA' : undefined} />}
        {fo.brs && <Kpi label="Retenues BRS subies" value={fmt(r.brs)} hint="à imputer sur vos impôts" />}
        <Kpi label={fo.tva ? 'Achats TTC' : 'Achats'} value={fmt(r.ach.reduce((s, a) => s + a.montant_ttc, 0))} />
      </div>

      <div className="grid lg:grid-cols-2 gap-x-4">
{fo.tva && (
        <Panel title="Déclaration de TVA" subtitle={`${r.fac.length} facture(s), ${r.avo.length} avoir(s), ${r.ach.length} facture(s) d'achat sur la période`}>
          <Line l="TVA collectée" v={fmt(r.tvaCollectee)} />
          {[...r.byRate.entries()].filter(([, e]) => e.base || e.tva).sort((a, b) => b[0] - a[0]).map(([rate, e]) => (
            <Line key={rate} indent l={`dont ventes à ${rate} %`} sub={`base HT ${fmt(e.base)}`} v={fmt(Math.round(e.tva))} />))}
          <Line l="− TVA sur avoirs" v={fmt(r.tvaAvoirs)} />
          <Line l="− TVA déductible sur achats" v={fmt(r.tvaDeductible)} />
          <Line l={tvaNette >= 0 ? 'TVA nette à reverser' : 'Crédit de TVA'} v={fmt(Math.abs(tvaNette))} strong />
        </Panel>
        )}

        <Panel title="Créances clients et dettes fournisseurs" subtitle="Reste dû au jour d'aujourd'hui, par ancienneté depuis l'échéance">
          {([['Non échu', 'nonEchu'], ['Retard 1 à 30 j', 'b30'], ['Retard 31 à 60 j', 'b60'], ['Retard 61 à 90 j', 'b90'], ['Retard de plus de 90 j', 'plus']] as const).map(([l, k]) => (
            <div key={k} className="grid grid-cols-[1fr_auto_auto] gap-4 px-4 py-2 border-b border-border text-sm"><span>{l}</span><span className="text-success font-semibold">{fmt(creances[k])}</span><span className="text-destructive font-semibold">{fmt(dettes[k])}</span></div>))}
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 px-4 py-2 text-[11px] text-muted-foreground"><span /><span>à encaisser</span><span>à payer</span></div>
        </Panel>

        <Panel title={fo.tva ? "Chiffre d'affaires HT par client" : "Chiffre d'affaires par client"}>
          {top(r.parClient, v => v).map(([id, v]) => <Line key={id} l={cliName(id)} v={fmt(v)} />)}
          {!r.parClient.size && <div className="px-4 py-6 text-sm text-muted-foreground text-center">Aucune vente sur la période</div>}
        </Panel>

        <Panel title="Ventes par produit ou service">
          {top(r.parProduit, v => v.ht).map(([n, v]) => <Line key={n} l={`${n} — ${new Intl.NumberFormat('fr-FR').format(v.qte)} vendu(s)`} v={fmt(v.ht)} />)}
          {!r.parProduit.size && <div className="px-4 py-6 text-sm text-muted-foreground text-center">Aucune vente sur la période</div>}
        </Panel>
      </div>
    </div>
  );
}
