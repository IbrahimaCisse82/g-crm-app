import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, ClipboardList, HandCoins, ShoppingCart, BellRing, Wallet, ChevronRight, Search, Plus } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/hooks/useAuth';
import { montantDu } from '@/lib/fiscal';
import { computeTreasury } from '@/lib/treasury';
import { activeModules } from '@/lib/modules';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Action = {
  id: string;
  label: string;
  Icon: React.ElementType;
  /** Fond de la tuile : chaque action a sa couleur, pour être reconnue sans lire. */
  tone: string;
  onClick: () => void;
};

/**
 * Accueil en actions : les gestes du quotidien en gros boutons, et les trois chiffres
 * qu'on regarde tous les jours. Pensé pour être compris sans vocabulaire comptable.
 */
export default function AccueilActions() {
  const { factures, journal, comptes, entreprise, clients, fmt } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [recuOpen, setRecuOpen] = useState(false);
  const [q, setQ] = useState('');

  const mods = activeModules((entreprise.data as { modules?: string[] | null } | undefined)?.modules);
  const prenom = String(user?.user_metadata?.full_name || '').trim().split(/\s+/)[0];

  // Factures pas encore payées entièrement, la plus récente d'abord
  const aPayer = useMemo(() => factures.data
    .map(f => ({ f, reste: Math.max(0, Math.round(montantDu(f) - (f.montant_regle || 0))) }))
    .filter(x => x.f.statut !== 'Payée' && x.reste > 0)
    .sort((a, b) => (b.f.date_facture || '').localeCompare(a.f.date_facture || '')), [factures.data]);
  const onMeDoit = aPayer.reduce((s, x) => s + x.reste, 0);
  const tre = useMemo(() => computeTreasury(journal.data, comptes.data), [journal.data, comptes.data]);

  const nomClient = (id: string | null) => {
    const c = clients.data.find(x => x.id === id);
    return c ? `${c.prenom || ''} ${c.nom || ''}`.trim() || c.entreprise || 'Client' : 'Client';
  };
  const liste = q.trim()
    ? aPayer.filter(x => `${nomClient(x.f.client_id)} ${x.f.numero}`.toLowerCase().includes(q.trim().toLowerCase()))
    : aPayer;

  const allerMonArgent = mods.has('tresorerie') ? () => navigate('/caisse') : undefined;
  const allerQuiMeDoit = () => navigate(mods.has('relances') ? '/relances' : '/factures');

  const actions: Action[] = [
    { id: 'devis', label: 'Faire un devis', Icon: ClipboardList, tone: 'bg-violet-600 text-white', onClick: () => navigate('/devis?nouveau=1') },
    { id: 'facture', label: 'Faire une facture', Icon: FilePlus2, tone: 'gradient-primary text-primary-foreground shadow-primary', onClick: () => navigate('/factures?nouveau=1') },
    { id: 'recu', label: 'J’ai reçu de l’argent', Icon: HandCoins, tone: 'bg-green-600 text-white', onClick: () => { setQ(''); setRecuOpen(true); } },
    ...(mods.has('depenses') || mods.has('tresorerie')
      ? [{ id: 'depense', label: 'J’ai dépensé', Icon: ShoppingCart, tone: 'bg-amber-500 text-white', onClick: () => navigate(mods.has('depenses') ? '/depenses?nouveau=1' : '/journal?nouveau=1') }]
      : []),
    { id: 'doit', label: 'Qui me doit ?', Icon: BellRing, tone: 'bg-rose-600 text-white', onClick: allerQuiMeDoit },
    ...(allerMonArgent ? [{ id: 'argent', label: 'Mon argent', Icon: Wallet, tone: 'bg-sky-600 text-white', onClick: allerMonArgent }] : []),
  ];

  const Chiffre = ({ label, value, color, onClick, big = false }: { label: string; value: number; color: string; onClick?: () => void; big?: boolean }) => {
    const body = (
      <>
        <span className="block text-[13px] lg:text-sm font-semibold text-muted-foreground">{label}</span>
        <span className={`block mt-1 font-black tabular-nums tracking-tight ${color} ${big ? 'text-[1.7rem] lg:text-3xl' : 'text-xl lg:text-2xl'}`}>{fmt(value)}</span>
      </>
    );
    const cls = `text-left rounded-2xl border border-border bg-card p-4 shadow-card ${big ? 'col-span-2 md:col-span-1' : ''}`;
    return onClick
      ? <button type="button" onClick={onClick} className={`${cls} hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>{body}</button>
      : <div className={cls}>{body}</div>;
  };

  return (
    <section aria-labelledby="accueil-titre" className="mb-6 lg:mb-8">
      <h2 id="accueil-titre" className="text-xl lg:text-2xl font-black tracking-tight">
        {prenom ? `Bonjour ${prenom}` : 'Bonjour'} <span aria-hidden>👋</span>
      </h2>

      {/* Les chiffres du jour */}
      <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-2.5 lg:gap-3.5">
        <Chiffre big label="On vous doit" value={onMeDoit} color={onMeDoit > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'} onClick={allerQuiMeDoit} />
        <Chiffre label="Dans la caisse" value={tre.caisse.solde} color="text-foreground" onClick={allerMonArgent} />
        <Chiffre label="Wave / Orange Money" value={tre.mobileMoney} color="text-foreground" onClick={allerMonArgent} />
      </div>

      {/* Les gestes du quotidien */}
      <h3 className="mt-6 mb-2.5 text-base lg:text-lg font-bold">Que voulez-vous faire ?</h3>
      <div className={`grid grid-cols-2 gap-2.5 lg:gap-3.5 ${actions.length === 6 ? 'md:grid-cols-3 xl:grid-cols-6' : actions.length === 5 ? 'md:grid-cols-3 xl:grid-cols-5' : actions.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        {actions.map((a, i) => (
          <button key={a.id} type="button" onClick={a.onClick}
            className={`${a.tone} ${i === 0 && actions.length % 2 === 1 ? 'col-span-2 md:col-span-1' : ''} rounded-2xl min-h-[104px] lg:min-h-[128px] p-4 flex flex-col items-start justify-between gap-3 text-left font-bold text-[17px] lg:text-lg leading-tight shadow-md hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40`}>
            <span className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center"><a.Icon className="w-6 h-6" aria-hidden /></span>
            <span>{a.label}</span>
          </button>
        ))}
      </div>

      {/* Qui vous a payé ? */}
      <Dialog open={recuOpen} onOpenChange={setRecuOpen}>
        <DialogContent className="max-w-md p-0 gap-0 max-h-[85vh] flex flex-col" onOpenAutoFocus={e => e.preventDefault()}>
          <DialogHeader className="p-5 pb-3 text-left">
            <DialogTitle className="text-xl font-black">Qui vous a payé ?</DialogTitle>
            <DialogDescription>Touchez le client : le reçu est préparé, vous vérifiez le montant.</DialogDescription>
          </DialogHeader>
          {aPayer.length > 6 && (
            <div className="px-5 pb-3">
              <label className="relative block">
                <span className="sr-only">Chercher un client</span>
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Nom du client…" inputMode="search"
                  className="w-full h-12 rounded-xl border border-border bg-background pl-9 pr-3 text-base focus:outline-none focus:ring-2 focus:ring-primary" />
              </label>
            </div>
          )}
          <div className="overflow-y-auto border-t border-border">
            {liste.length ? liste.map(({ f, reste }) => (
              <button key={f.id} type="button" onClick={() => { setRecuOpen(false); navigate(`/factures?encaisser=${f.id}`); }}
                className="w-full flex items-center gap-3 px-5 py-3.5 border-b border-border text-left hover:bg-muted/60 focus-visible:bg-muted focus-visible:outline-none">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-base truncate">{nomClient(f.client_id)}</span>
                  <span className="block text-xs text-muted-foreground">Facture {f.numero}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block font-black tabular-nums">{fmt(reste)}</span>
                  <span className="block text-[11px] text-muted-foreground">reste à payer</span>
                </span>
                <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" aria-hidden />
              </button>
            )) : (
              <p className="px-5 py-8 text-center text-muted-foreground">
                {aPayer.length ? 'Aucun client ne correspond.' : 'Aucune facture n’attend de paiement.'}
              </p>
            )}
          </div>
          {mods.has('tresorerie') && (
            <div className="p-4 border-t border-border">
              <button type="button" onClick={() => { setRecuOpen(false); navigate('/journal?nouveau=1'); }}
                className="w-full h-12 rounded-xl border border-border font-semibold inline-flex items-center justify-center gap-2 hover:bg-muted">
                <Plus className="w-4 h-4" aria-hidden /> Autre argent reçu, sans facture
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
