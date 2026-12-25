import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Check, ChevronDown, FileText, Wallet, BellRing, Package, Truck, BarChart3,
  Receipt, Fingerprint, Smartphone, ShieldCheck, Download, Menu, X, MessageCircle,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Données de la page (exemples clairement signalés comme tels)       */
/* ------------------------------------------------------------------ */

const ETAPES = [
  { n: '01', titre: 'Devis', texte: 'Le client accepte : un toucher le transforme en facture, sans rien ressaisir.' },
  { n: '02', titre: 'Facture', texte: 'Numérotée, avec NINEA, RCCM, TVA et BRS au bon endroit. PDF signé, partagé par WhatsApp.' },
  { n: '03', titre: 'Encaissement', texte: 'Wave, Orange Money, espèces : chaque paiement émet son reçu et entre en trésorerie.' },
  { n: '04', titre: 'Pilotage', texte: 'Qui vous doit quoi, depuis quand, et la TVA du mois : à jour, sans tableur à côté.' },
];

const MODULES = [
  { icon: FileText, titre: 'Ventes', texte: 'Clients, devis, factures, avoirs, reçus et catalogue. Le cœur, toujours inclus.' },
  { icon: Wallet, titre: 'Trésorerie', texte: 'Caisse, Wave, Orange Money, Yas, banque : chaque solde, et le journal de chaque mouvement.' },
  { icon: Receipt, titre: 'Dépenses', texte: 'Loyer, salaires, transport : notées par catégorie en dix secondes.' },
  { icon: Truck, titre: 'Fournisseurs & achats', texte: 'Factures d’achat, échéances, paiements partiels : ce que vous devez, à qui.' },
  { icon: BellRing, titre: 'Relances', texte: 'Factures en retard classées par ancienneté, relance WhatsApp prête à envoyer.' },
  { icon: Package, titre: 'Stock', texte: 'Les ventes font sortir le stock, les achats le font entrer. Alerte avant la rupture.' },
  { icon: BarChart3, titre: 'Rapports & TVA', texte: 'Chiffre d’affaires, TVA à reverser, BRS subies, créances par ancienneté, export SYSCOHADA.' },
];

const FAQ = [
  {
    q: 'Mes factures sont-elles conformes ?',
    r: 'Elles portent vos mentions légales (NINEA, RCCM, adresse), une numérotation continue, le détail de la TVA par taux et le montant en lettres. La retenue à la source (BRS) ne s’applique qu’aux prestations de services. Vous n’êtes pas assujetti à la TVA ? Un réglage, et la mention « TVA non applicable » remplace la TVA partout.',
  },
  {
    q: 'Faut-il installer quelque chose ?',
    r: 'Non. G-CRM s’ouvre dans le navigateur de votre téléphone ou de votre ordinateur. Sur téléphone, vous pouvez l’ajouter à l’écran d’accueil comme une application, et la déverrouiller avec votre empreinte ou Face ID.',
  },
  {
    q: 'Et mon comptable ?',
    r: 'Il reçoit ce dont il a besoin sans ressaisie : export des écritures SYSCOHADA (ventes, achats, TVA), export TVA par taux et export complet de vos données. Rien ne remplace son conseil, mais il ne repart plus de vos carnets.',
  },
  {
    q: 'Que se passe-t-il si je fais une erreur sur une facture ?',
    r: 'Tant qu’elle n’est ni payée ni créditée, vous la modifiez. Ensuite, on la corrige par un avoir, comme l’exige la loi : la facture émise ne change plus, et tout reste tracé.',
  },
  {
    q: 'Mes données restent-elles à moi ?',
    r: 'Oui. Chaque compte est isolé des autres, et la connexion est chiffrée. À tout moment, vous téléchargez l’intégralité de vos données (CSV et JSON) depuis « Archives & données ». Vos factures, reçus et avoirs sont conservés 10 ans, comme le demande la loi fiscale.',
  },
  {
    q: 'Comment payer l’abonnement Pro ?',
    r: 'Par Mobile Money, depuis la page Abonnement de l’application. Jusqu’au 31 mars 2027, Pro est offert à tous : rien à payer pour l’instant, aucune carte bancaire demandée.',
  },
];

/* ------------------------------------------------------------------ */
/*  Petits composants                                                   */
/* ------------------------------------------------------------------ */

const Eyebrow = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-primary">{children}</p>
);

const CtaPrimary = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <Link
    to="/login?signup=1"
    className={`inline-flex items-center justify-center gap-2 rounded-xl gradient-primary text-primary-foreground font-bold shadow-primary px-6 py-3.5 min-h-12 hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${className}`}
  >
    {children}
  </Link>
);

/** La facture d'exemple du haut de page : montre le produit plutôt que de le décrire. */
function FactureExemple() {
  const lignes = [
    { d: 'Riz parfumé — sac 25 kg', q: '20', pu: '15 000', tva: '18 %', m: '300 000' },
    { d: 'Livraison Dakar – Thiès', q: '1', pu: '35 000', tva: '18 %', m: '35 000' },
    { d: 'Conseil export (prestation)', q: '1', pu: '50 000', tva: '0 %', m: '50 000' },
  ];
  return (
    <figure aria-label="Exemple de facture G-CRM" className="relative rounded-2xl border border-border bg-card shadow-2xl shadow-primary/10 overflow-hidden text-[12px] sm:text-[13px]">
      <div className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-border">
        <div className="min-w-0">
          <div className="font-black text-foreground">Boutique Ndiaye & Fils</div>
          <div className="text-[11px] text-muted-foreground">NINEA 000000000 2G3 · RCCM SN-DKR-2026-B-00000</div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-black tracking-wide text-foreground">FACTURE</div>
          <div className="text-[11px] font-bold text-primary">FAC-2026-00042</div>
        </div>
      </div>
      <table className="w-full">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
            <th className="text-left font-semibold px-4 sm:px-5 py-2">Désignation</th>
            <th className="text-right font-semibold px-2 py-2 hidden sm:table-cell">Qté</th>
            <th className="text-right font-semibold px-2 py-2 hidden sm:table-cell">TVA</th>
            <th className="text-right font-semibold px-4 sm:px-5 py-2">Montant</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {lignes.map(l => (
            <tr key={l.d} className="border-t border-border">
              <td className="px-4 sm:px-5 py-2 text-foreground">
                {l.d}
                <span className="block sm:hidden text-[10.5px] text-muted-foreground">{l.q} × {l.pu} · TVA {l.tva}</span>
              </td>
              <td className="text-right px-2 py-2 text-muted-foreground hidden sm:table-cell">{l.q}</td>
              <td className="text-right px-2 py-2 text-muted-foreground hidden sm:table-cell">{l.tva}</td>
              <td className="text-right px-4 sm:px-5 py-2 font-semibold text-foreground">{l.m}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="px-4 sm:px-5 py-3 border-t border-border space-y-1 tabular-nums">
        <div className="flex justify-between text-muted-foreground"><dt>Total HT</dt><dd>385 000</dd></div>
        <div className="flex justify-between text-muted-foreground"><dt>TVA 18 %</dt><dd>60 300</dd></div>
        <div className="flex justify-between font-bold text-foreground"><dt>Total TTC</dt><dd>445 300</dd></div>
        <div className="flex justify-between text-amber-600 dark:text-amber-400"><dt>Retenue BRS 5 % <span className="text-[10.5px]">(sur 50 000 de prestations)</span></dt><dd>− 2 500</dd></div>
      </dl>
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-primary/10">
        <span className="font-black text-foreground">Net à payer</span>
        <span className="font-black text-primary text-base sm:text-lg tabular-nums">442 800 FCFA</span>
      </div>
      <figcaption className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 text-[10.5px] uppercase tracking-wider text-muted-foreground border-t border-border">
        <span>Exemple · données fictives</span>
        <span className="inline-flex items-center gap-1.5 font-bold text-primary normal-case tracking-normal text-[11.5px]">
          <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Réglée 200 000 · Wave
        </span>
      </figcaption>
    </figure>
  );
}

/** Aperçu d'une relance WhatsApp, telle que G-CRM la prépare. */
function RelanceExemple() {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xl shadow-primary/5">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-bold text-foreground">Relances · 3 factures en retard</span>
        <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground">Exemple</span>
      </div>
      <ul className="divide-y divide-border text-[13px]">
        {[
          { c: 'Quincaillerie Diop', n: 'FAC-2026-00031', j: '12 j', r: '118 000' },
          { c: 'Restaurant Le Baobab', n: 'FAC-2026-00027', j: '27 j', r: '64 900' },
          { c: 'Cabinet Sow', n: 'FAC-2026-00019', j: '41 j', r: '236 000' },
        ].map(x => (
          <li key={x.n} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block font-semibold text-foreground truncate">{x.c}</span>
              <span className="block text-[11px] text-muted-foreground">{x.n} · retard {x.j}</span>
            </span>
            <span className="font-bold tabular-nums text-destructive shrink-0">{x.r}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl bg-[#e7fbe9] dark:bg-emerald-950/40 p-3 text-[12.5px] text-foreground leading-relaxed">
        Bonjour, sauf erreur de notre part, la facture <b>FAC-2026-00031</b> de <b>118 000 FCFA</b> est échue depuis 12 jours.
        Vous pouvez la régler par Wave ou Orange Money. Merci !
        <span className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
          <MessageCircle className="w-3.5 h-3.5" aria-hidden /> Ouvrir dans WhatsApp — vous appuyez sur Envoyer
        </span>
      </div>
    </div>
  );
}

/** Mini déclaration de TVA du mois. */
function TvaExemple() {
  return (
    <div className="rounded-2xl border border-border bg-card shadow-xl shadow-primary/5 overflow-hidden text-[13px] tabular-nums">
      <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-border">
        <span className="text-xs font-bold text-foreground">Déclaration de TVA · décembre</span>
        <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground">Exemple</span>
      </div>
      <dl className="divide-y divide-border">
        <div className="flex justify-between px-4 sm:px-5 py-2.5"><dt>TVA collectée</dt><dd className="font-semibold">243 900</dd></div>
        <div className="flex justify-between px-4 sm:px-5 py-2.5 pl-8 text-muted-foreground"><dt>dont ventes à 18 % <span className="block text-[11px]">base HT 1 355 000</span></dt><dd>243 900</dd></div>
        <div className="flex justify-between px-4 sm:px-5 py-2.5 text-muted-foreground"><dt>− TVA sur avoirs</dt><dd>6 300</dd></div>
        <div className="flex justify-between px-4 sm:px-5 py-2.5 text-muted-foreground"><dt>− TVA déductible sur achats</dt><dd>18 000</dd></div>
        <div className="flex justify-between px-4 sm:px-5 py-3 font-black text-foreground bg-primary/5"><dt>TVA nette à reverser</dt><dd className="text-primary">219 600 FCFA</dd></div>
      </dl>
      <div className="flex flex-wrap gap-2 px-4 sm:px-5 py-3 border-t border-border">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11.5px] font-semibold text-muted-foreground"><Download className="w-3.5 h-3.5" aria-hidden /> TVA (CSV)</span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[11.5px] font-semibold text-muted-foreground"><FileText className="w-3.5 h-3.5" aria-hidden /> Écritures SYSCOHADA</span>
      </div>
    </div>
  );
}

/** Téléphone : l'application installée, déverrouillée à l'empreinte. */
function TelephoneExemple() {
  return (
    <div className="mx-auto w-[248px] rounded-[2.2rem] border-[7px] border-foreground/90 bg-background shadow-2xl overflow-hidden" aria-label="L'application G-CRM sur téléphone">
      <div className="flex justify-between px-5 pt-2.5 text-[10px] font-semibold text-foreground"><span>09:41</span><span>●●● 4G</span></div>
      <div className="px-4 pt-5 pb-6 flex flex-col items-center text-center gap-3">
        <div className="w-14 h-14 rounded-full gradient-primary flex items-center justify-center text-primary-foreground font-black">AN</div>
        <div>
          <div className="text-[15px] font-black text-foreground">Bon retour, Awa</div>
          <div className="text-[11px] text-muted-foreground">Boutique Ndiaye & Fils</div>
        </div>
        <div className="w-full rounded-xl gradient-primary text-primary-foreground text-[12.5px] font-bold py-2.5 flex items-center justify-center gap-1.5">
          <Fingerprint className="w-4 h-4" aria-hidden /> Empreinte / Face ID
        </div>
        <div className="w-full grid grid-cols-2 gap-2 pt-2 text-left">
          {[['À encaisser', '418 900'], ['Trésorerie', '1 236 500'], ['Factures du mois', '23'], ['Stock bas', '2 articles']].map(([l, v]) => (
            <div key={l} className="rounded-xl border border-border p-2.5">
              <div className="text-[9.5px] uppercase tracking-wider text-muted-foreground">{l}</div>
              <div className="text-[13px] font-black text-foreground tabular-nums">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                                */
/* ------------------------------------------------------------------ */

export default function LandingPage() {
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<number | null>(0);
  const nav = [
    { href: '#fonctionnement', label: 'Comment ça marche' },
    { href: '#modules', label: 'Modules' },
    { href: '#tarifs', label: 'Tarifs' },
    { href: '#faq', label: 'Questions' },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-card focus:px-3 focus:py-2 focus:rounded-lg">Aller au contenu</a>

      {/* Barre de navigation */}
      <header className="sticky top-0 z-50 bg-background/85 backdrop-blur-md border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0" aria-label="G-CRM — accueil">
            <span className="w-9 h-9 rounded-xl gradient-primary flex items-center justify-center shadow-primary">
              <span className="text-lg font-black text-primary-foreground">G</span>
            </span>
            <span className="font-black text-lg tracking-tight">G-CRM</span>
          </Link>
          <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-7 text-sm font-semibold text-muted-foreground">
            {nav.map(n => <a key={n.href} href={n.href} className="hover:text-foreground transition-colors">{n.label}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="hidden sm:inline-flex text-sm font-semibold text-muted-foreground hover:text-foreground px-3 py-2">Connexion</Link>
            <Link to="/login?signup=1" className="hidden sm:inline-flex items-center rounded-lg gradient-primary text-primary-foreground text-sm font-bold px-4 py-2.5 shadow-primary">Créer mon compte</Link>
            <button type="button" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'}
              className="md:hidden w-11 h-11 -mr-2 flex items-center justify-center rounded-lg text-foreground hover:bg-muted">
              {menu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
        {menu && (
          <div className="md:hidden border-t border-border bg-background px-4 pb-4">
            <nav aria-label="Navigation mobile" className="flex flex-col py-2">
              {nav.map(n => <a key={n.href} href={n.href} onClick={() => setMenu(false)} className="py-3 text-[15px] font-semibold border-b border-border last:border-0">{n.label}</a>)}
            </nav>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link to="/login" className="inline-flex items-center justify-center rounded-xl border border-border font-semibold py-3">Connexion</Link>
              <Link to="/login?signup=1" className="inline-flex items-center justify-center rounded-xl gradient-primary text-primary-foreground font-bold py-3">Créer mon compte</Link>
            </div>
          </div>
        )}
      </header>

      <main id="contenu">
        {/* Accroche */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,hsl(var(--primary)/0.12),transparent_55%)]" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-24 grid lg:grid-cols-[1.05fr_1fr] gap-12 lg:gap-14 items-center">
            <div>
              <Eyebrow>Factures · Encaissements · Trésorerie · TVA</Eyebrow>
              <h1 className="mt-4 text-[2.1rem] leading-[1.08] sm:text-5xl lg:text-[3.4rem] font-black tracking-tight">
                Vous facturez. Vos clients paient par Wave ou Orange Money.{' '}
                <span className="text-primary">Votre trésorerie suit.</span>
              </h1>
              <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
                G-CRM est la gestion commerciale des TPE et PME d’Afrique de l’Ouest : des devis aux encaissements,
                chaque facture porte vos mentions légales, chaque paiement émet son reçu, et vous savez à tout moment
                qui vous doit quoi.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <CtaPrimary>Créer mon compte gratuit <ArrowRight className="w-4 h-4" aria-hidden /></CtaPrimary>
                <a href="#fonctionnement" className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card font-semibold px-6 py-3.5 min-h-12 hover:border-primary/50 transition-colors">
                  Voir comment ça marche
                </a>
              </div>
              <p className="mt-4 text-[13px] text-muted-foreground">
                Sans carte bancaire · aucune installation · <b className="text-foreground">Pro offert jusqu’au 31 mars 2027</b>
              </p>
            </div>
            <div className="relative">
              <FactureExemple />
              <div className="hidden sm:flex absolute -bottom-6 -left-6 items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-xl">
                <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><Receipt className="w-4 h-4" aria-hidden /></span>
                <span className="text-[12px] leading-tight">
                  <b className="block text-foreground">Reçu REC-2026-00118 émis</b>
                  <span className="text-muted-foreground">200 000 FCFA · Wave</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Ce qui est déjà prévu (faits produits vérifiables, pas de chiffres inventés) */}
        <section aria-label="Points forts" className="border-y border-border bg-card/50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid sm:grid-cols-3 gap-6 sm:gap-8">
            {[
              { t: 'Mentions DGI', d: 'NINEA, RCCM, TVA par taux, BRS sur les prestations, montant en lettres.' },
              { t: 'Mobile Money', d: 'Wave, Orange Money, Yas, espèces, virement, chèque : un reçu à chaque paiement.' },
              { t: 'SYSCOHADA', d: 'Écritures de ventes, d’achats et de TVA exportées pour votre comptable.' },
            ].map(x => (
              <div key={x.t}>
                <div className="text-lg font-black text-foreground">{x.t}</div>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{x.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Le fonctionnement */}
        <section id="fonctionnement" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <Eyebrow>Le fonctionnement</Eyebrow>
          <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight max-w-2xl">Une seule saisie. Le reste en découle.</h2>
          <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ETAPES.map(e => (
              <li key={e.n} className="rounded-2xl border border-border bg-card p-5">
                <span className="text-sm font-black text-primary tabular-nums">{e.n}</span>
                <h3 className="mt-2 text-lg font-black">{e.titre}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{e.texte}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Relances */}
        <section className="bg-card/50 border-y border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
            <div>
              <Eyebrow>Les relances</Eyebrow>
              <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">L’argent qu’on vous doit ne dort plus dans un carnet.</h2>
              <p className="mt-4 text-muted-foreground leading-relaxed">
                Les factures en retard se classent seules par ancienneté. Un toucher prépare le message WhatsApp
                avec le numéro, le montant et le moyen de paiement : vous relisez, vous envoyez.
                Les numéros étrangers sont gérés, indicatif compris.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm">
                {['Retards de 1 à 30, 31 à 60, plus de 90 jours', 'Paiements partiels suivis jusqu’au dernier franc', 'Historique de chaque relance envoyée'].map(t => (
                  <li key={t} className="flex gap-2.5"><Check className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden /><span>{t}</span></li>
                ))}
              </ul>
            </div>
            <RelanceExemple />
          </div>
        </section>

        {/* TVA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div className="lg:order-2">
            <Eyebrow>La TVA et la comptabilité</Eyebrow>
            <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Votre déclaration est prête avant que vous la cherchiez.</h2>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              TVA collectée par taux, avoirs déduits, TVA déductible sur vos achats : le mois se calcule à partir de vos
              documents, au franc près. Pas assujetti ? Choisissez « sans TVA » et elle disparaît de toute l’application,
              y compris de vos PDF.
            </p>
          </div>
          <div className="lg:order-1"><TvaExemple /></div>
        </section>

        {/* Modules */}
        <section id="modules" className="scroll-mt-20 bg-card/50 border-y border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="max-w-2xl">
              <Eyebrow>Les modules</Eyebrow>
              <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Le même socle, votre activité.</h2>
              <p className="mt-4 text-muted-foreground leading-relaxed">
                À l’inscription, dites si vous vendez des produits, des services ou les deux, et activez seulement ce qui vous sert.
                Le menu s’adapte ; vous changez d’avis quand vous voulez.
              </p>
            </div>
            <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {MODULES.map(m => (
                <li key={m.titre} className="rounded-2xl border border-border bg-background p-5 flex gap-4">
                  <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><m.icon className="w-5 h-5" aria-hidden /></span>
                  <span>
                    <span className="block font-black">{m.titre}</span>
                    <span className="block mt-1 text-sm text-muted-foreground leading-relaxed">{m.texte}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Téléphone */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid lg:grid-cols-[1fr_auto] gap-12 items-center">
          <div>
            <Eyebrow>Sur le téléphone</Eyebrow>
            <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Votre boutique n’a pas de bureau. Elle a un téléphone.</h2>
            <p className="mt-4 text-muted-foreground leading-relaxed max-w-xl">
              Facturer au comptoir, encaisser en livraison, vérifier un solde entre deux clients : tout tient dans
              le téléphone, sans rien télécharger d’une boutique d’applications.
            </p>
            <dl className="mt-8 grid sm:grid-cols-3 gap-6">
              {[
                { icon: Smartphone, t: 'S’installe en un geste', d: 'Ajoutée à l’écran d’accueil, elle s’ouvre comme une application.' },
                { icon: Fingerprint, t: 'Empreinte ou Face ID', d: 'Verrouillage automatique après 5 minutes sans activité.' },
                { icon: ShieldCheck, t: 'Vos données vous suivent', d: 'Téléphone, tablette, ordinateur : le même compte, à jour partout.' },
              ].map(x => (
                <div key={x.t}>
                  <dt className="flex items-center gap-2 font-black"><x.icon className="w-4 h-4 text-primary" aria-hidden />{x.t}</dt>
                  <dd className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{x.d}</dd>
                </div>
              ))}
            </dl>
          </div>
          <TelephoneExemple />
        </section>

        {/* Tarifs */}
        <section id="tarifs" className="scroll-mt-20 bg-card/50 border-y border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="text-center max-w-2xl mx-auto">
              <Eyebrow>Tarifs</Eyebrow>
              <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Commencez gratuitement. Passez Pro quand vous grandissez.</h2>
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary/10 text-primary text-sm font-bold px-4 py-2">
                Offre de lancement : Pro offert à tous jusqu’au 31 mars 2027
              </p>
            </div>
            <div className="mt-10 grid md:grid-cols-2 gap-5 max-w-4xl mx-auto">
              <div className="rounded-2xl border border-border bg-background p-6 sm:p-7 flex flex-col">
                <h3 className="text-lg font-black">Gratuit</h3>
                <p className="mt-1 text-sm text-muted-foreground">Pour démarrer et facturer ses premiers clients.</p>
                <p className="mt-5"><span className="text-4xl font-black tabular-nums">0</span> <span className="text-muted-foreground">FCFA / mois</span></p>
                <ul className="mt-6 space-y-2.5 text-sm flex-1">
                  {['10 clients', '10 factures et 10 devis par mois', 'Encaissements et reçus', 'Trésorerie Mobile Money'].map(t => (
                    <li key={t} className="flex gap-2.5"><Check className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden />{t}</li>
                  ))}
                </ul>
                <Link to="/login?signup=1" className="mt-7 inline-flex items-center justify-center rounded-xl border border-border font-bold py-3 min-h-12 hover:border-primary/60 transition-colors">Créer mon compte</Link>
              </div>
              <div className="relative rounded-2xl border-2 border-primary bg-background p-6 sm:p-7 flex flex-col shadow-xl shadow-primary/10">
                <span className="absolute -top-3 left-6 rounded-full gradient-primary text-primary-foreground text-[11px] font-bold px-3 py-1">Recommandé</span>
                <h3 className="text-lg font-black">Pro</h3>
                <p className="mt-1 text-sm text-muted-foreground">Pour gérer toute l’activité, sans limite.</p>
                <p className="mt-5"><span className="text-4xl font-black tabular-nums">5&nbsp;000</span> <span className="text-muted-foreground">FCFA / mois</span></p>
                <ul className="mt-6 space-y-2.5 text-sm flex-1">
                  {['Clients, factures et devis illimités', 'PDF à votre en-tête, avec signature', 'Tous les modules : achats, stock, relances', 'Rapports, TVA et export SYSCOHADA'].map(t => (
                    <li key={t} className="flex gap-2.5"><Check className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden />{t}</li>
                  ))}
                </ul>
                <CtaPrimary className="mt-7">Profiter de l’offre <ArrowRight className="w-4 h-4" aria-hidden /></CtaPrimary>
                <p className="mt-3 text-center text-[12px] text-muted-foreground">Paiement par Mobile Money · sans engagement</p>
              </div>
            </div>
          </div>
        </section>

        {/* Questions */}
        <section id="faq" className="scroll-mt-20 max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <Eyebrow>Avant de vous lancer</Eyebrow>
          <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Ce qu’on nous demande le plus souvent.</h2>
          <div className="mt-8 divide-y divide-border border-y border-border">
            {FAQ.map((f, i) => {
              const isOpen = open === i;
              return (
                <div key={f.q}>
                  <h3>
                    <button type="button" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen} aria-controls={`faq-${i}`}
                      className="w-full flex items-center justify-between gap-4 py-4 min-h-14 text-left font-bold text-[15px] sm:text-base hover:text-primary transition-colors">
                      {f.q}
                      <ChevronDown className={`w-5 h-5 shrink-0 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                    </button>
                  </h3>
                  <div id={`faq-${i}`} hidden={!isOpen} className="pb-5 text-[15px] text-muted-foreground leading-relaxed">{f.r}</div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Appel final */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="rounded-3xl gradient-primary text-primary-foreground px-6 py-12 sm:px-14 sm:py-16 grid lg:grid-cols-[1fr_auto] gap-8 items-center">
            <div>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight">Votre première facture, en deux minutes.</h2>
              <p className="mt-3 text-primary-foreground/85 max-w-xl leading-relaxed">
                Créez votre compte, ajoutez un client, émettez une facture. Comparez-la, ligne à ligne, avec celle de votre carnet.
              </p>
            </div>
            <Link to="/login?signup=1" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-[hsl(168,100%,26%)] font-bold px-7 py-3.5 min-h-12 shadow-lg hover:-translate-y-0.5 transition-transform">
              Créer mon compte gratuit <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      {/* Pied de page */}
      <footer className="border-t border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr] gap-10">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center"><span className="text-sm font-black text-primary-foreground">G</span></span>
              <span className="font-black">G-CRM</span>
            </div>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed max-w-sm">
              Factures, encaissements Mobile Money, trésorerie et TVA, pour les TPE et PME d’Afrique de l’Ouest.
              Une solution de GROW HUB SARL, Dakar.
            </p>
            <a href="mailto:g-crm@growhubsenegal.com" className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">g-crm@growhubsenegal.com</a>
          </div>
          <nav aria-label="Produit">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Produit</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {nav.map(n => <li key={n.href}><a href={n.href} className="hover:text-primary">{n.label}</a></li>)}
              <li><Link to="/login" className="hover:text-primary">Connexion</Link></li>
            </ul>
          </nav>
          <nav aria-label="Informations légales">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Légal</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/cgu" className="hover:text-primary">Conditions d’utilisation</Link></li>
              <li><Link to="/confidentialite" className="hover:text-primary">Politique de confidentialité</Link></li>
              <li><Link to="/protection-donnees" className="hover:text-primary">Protection des données</Link></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row gap-2 justify-between text-[12px] text-muted-foreground">
            <span>© {new Date().getFullYear()} GROWHUB SARL — Société de droit sénégalais · Dakar, Sénégal</span>
            <span>Fait à Dakar, pour l’Afrique de l’Ouest</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
