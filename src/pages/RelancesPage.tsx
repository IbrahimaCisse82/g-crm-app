import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BellRing, MessageCircle, MessageSquare, Mail, Phone } from 'lucide-react';
import { Panel, Empty, Kpi, Badge, chip } from '@/components/ux/kit';
import { RowActions } from '@/components/ux/RowActions';
import { useRelances } from '@/hooks/useModulesData';
import { useApp } from '@/context/AppContext';
import { montantDu } from '@/lib/fiscal';
import { todayISO } from '@/lib/validation';
import { formatDate } from '@/lib/formatDate';
import { errorMessage } from '@/lib/errors';
import type { Relance } from '@/types/modules';

type Bucket = 'all' | 'bientot' | '1-30' | '31-60' | '61-90' | '90+';
const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);

/** Numéro international pour WhatsApp / SMS (Sénégal par défaut : 9 chiffres → 221…). */
export function intlPhone(raw: string | null | undefined, indicatif = '221'): string | null {
  const d = (raw || '').replace(/\D/g, '').replace(/^00/, '');
  if (d.length < 8) return null;
  if (d.length <= 9) return indicatif + d;
  return d;
}

export default function RelancesPage() {
  const { factures, clients, fmt, entreprise } = useApp();
  const relances = useRelances();
  const [bucket, setBucket] = useState<Bucket>('all');
  const today = todayISO();
  const indicatif = ({ SN: '221', CI: '225', ML: '223', BF: '226', BJ: '229', TG: '228', NE: '227', GN: '224' } as Record<string, string>)[entreprise.data?.pays || 'SN'] || '221';

  const rows = useMemo(() => factures.data
    .map(f => {
      const reste = Math.round(montantDu(f) - (f.montant_regle || 0));
      const ech = f.date_echeance || f.date_facture;
      const retard = daysBetween(ech, today);
      const last = relances.data.filter(r => r.facture_id === f.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      const nb = relances.data.filter(r => r.facture_id === f.id).length;
      return { f, reste, ech, retard, last, nb, client: clients.data.find(c => c.id === f.client_id) };
    })
    .filter(r => r.reste > 0 && r.f.statut !== 'Annulée' && r.retard >= -7)
    .sort((a, b) => b.retard - a.retard), [factures.data, clients.data, relances.data, today]);

  const inBucket = (r: typeof rows[0], b: Bucket) => b === 'all' ? true
    : b === 'bientot' ? r.retard <= 0 && r.retard >= -7
    : b === '1-30' ? r.retard >= 1 && r.retard <= 30 : b === '31-60' ? r.retard > 30 && r.retard <= 60
    : b === '61-90' ? r.retard > 60 && r.retard <= 90 : r.retard > 90;
  const echues = rows.filter(r => r.retard > 0);
  const list = rows.filter(r => inBucket(r, bucket));

  const message = (r: typeof rows[0]) => {
    const nom = r.client ? `${r.client.prenom || ''} ${r.client.nom || ''}`.trim() : '';
    return `Bonjour${nom ? ' ' + nom : ''},\n\nSauf erreur de notre part, la facture ${r.f.numero} du ${formatDate(r.f.date_facture)} présente un reste à payer de ${fmt(r.reste)}`
      + (r.retard > 0 ? ` (échéance du ${formatDate(r.ech)} dépassée de ${r.retard} jour${r.retard > 1 ? 's' : ''})`
        : r.retard === 0 ? ` (échéance aujourd'hui, ${formatDate(r.ech)})` : ` (échéance le ${formatDate(r.ech)})`) + '.'
      + `\nMerci de bien vouloir procéder au règlement. Si le paiement a déjà été effectué, merci de ne pas tenir compte de ce message.\n\nCordialement,\n${entreprise.data?.nom || ''}`;
  };

  const send = async (r: typeof rows[0], canal: Relance['canal']) => {
    const tel = intlPhone(r.client?.telephone, indicatif);
    const text = message(r);
    let url = '';
    if (canal === 'WhatsApp') { if (!tel) return toast.error("Ce client n'a pas de numéro de téléphone valide"); url = `https://wa.me/${tel}?text=${encodeURIComponent(text)}`; }
    if (canal === 'SMS') { if (!tel) return toast.error("Ce client n'a pas de numéro de téléphone valide"); url = `sms:+${tel}?body=${encodeURIComponent(text)}`; }
    if (canal === 'E-mail') { if (!r.client?.email) return toast.error("Ce client n'a pas d'adresse e-mail"); url = `mailto:${r.client.email}?subject=${encodeURIComponent(`Relance — facture ${r.f.numero}`)}&body=${encodeURIComponent(text)}`; }
    if (url) window.open(url, '_blank', 'noopener');
    try {
      await relances.add({ facture_id: r.f.id, canal });
      toast.success(canal === 'Appel' ? 'Appel de relance noté' : `Relance ${canal} préparée et notée dans l'historique`);
    } catch (e: unknown) { toast.error(errorMessage(e, "Impossible d'enregistrer la relance")); }
  };

  const tone = (d: number) => d <= 0 ? 'muted' : d <= 30 ? 'warning' : 'danger';
  const sum = (b: Bucket) => rows.filter(r => inBucket(r, b)).reduce((s, r) => s + r.reste, 0);

  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 lg:gap-3 mb-4">
        <Kpi label="Factures échues" value={echues.length} tone={echues.length ? 'danger' : 'default'} hint={fmt(echues.reduce((s, r) => s + r.reste, 0))} />
        <Kpi label="Retard 1 à 30 jours" value={fmt(sum('1-30'))} tone="warning" />
        <Kpi label="Retard 31 à 90 jours" value={fmt(sum('31-60') + sum('61-90'))} tone="danger" />
        <Kpi label="Retard de plus de 90 jours" value={fmt(sum('90+'))} tone="danger" />
      </div>
      <Panel title={`Relances (${list.length})`} subtitle="Factures non soldées échues ou arrivant à échéance dans 7 jours. Un clic prépare le message ; vous l’envoyez depuis WhatsApp, vos SMS ou votre messagerie.">
        <div className="px-4 py-2 border-b border-border flex gap-2 overflow-x-auto no-scrollbar">
          {([['all', 'Toutes'], ['bientot', 'À échéance (7 j)'], ['1-30', '1–30 j'], ['31-60', '31–60 j'], ['61-90', '61–90 j'], ['90+', '+90 j']] as [Bucket, string][])
            .map(([b, l]) => <button key={b} className={chip(bucket === b)} onClick={() => setBucket(b)}>{l}</button>)}
        </div>
        {list.length ? list.map(r => (
          <div key={r.f.id} className="px-4 py-3 border-b border-border flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm text-foreground">{r.f.numero}</span>
                <Badge tone={tone(r.retard)}>{r.retard < 0 ? `échéance dans ${-r.retard} j` : r.retard === 0 ? "échéance aujourd'hui" : `${r.retard} j de retard`}</Badge>
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {r.client ? `${r.client.prenom || ''} ${r.client.nom || ''}`.trim() : '—'} · échéance {formatDate(r.ech)}
                {r.last ? ` · ${r.nb} relance${r.nb > 1 ? 's' : ''}, dernière ${formatDate(r.last.created_at.slice(0, 10))} (${r.last.canal})` : ' · jamais relancée'}
              </div>
            </div>
            <div className="text-right shrink-0"><div className="font-bold text-sm text-destructive">{fmt(r.reste)}</div><div className="text-[10.5px] text-muted-foreground">reste dû</div></div>
            <RowActions subject={r.f.numero} actions={[
              { label: 'WhatsApp', icon: MessageCircle, primary: true, onClick: () => send(r, 'WhatsApp') },
              { label: 'SMS', icon: MessageSquare, onClick: () => send(r, 'SMS') },
              { label: 'E-mail', icon: Mail, onClick: () => send(r, 'E-mail') },
              { label: 'Noter un appel', icon: Phone, onClick: () => send(r, 'Appel') },
            ]} />
          </div>
        )) : <Empty icon={<BellRing className="h-10 w-10" />} text="Aucune facture à relancer" />}
      </Panel>
    </div>
  );
}
