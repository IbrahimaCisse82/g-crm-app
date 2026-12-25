import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { MODULES_PUBLICS, ETAPES_PUBLIQUES } from '@/content/modules';
import {
  ArrowRight, Check, ChevronDown, FileText, Receipt, Fingerprint, Smartphone, ShieldCheck, Download, MessageCircle,
  Banknote, Landmark, ClipboardList, FilePlus2, HandCoins, ShoppingCart, BellRing, Wallet,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Données de la page (exemples clairement signalés comme tels)       */
/* ------------------------------------------------------------------ */



const FAQ = [
  {
    q: 'Mes factures sont-elles conformes ?',
    r: 'Elles portent vos mentions légales (NINEA, RCCM, adresse), une numérotation continue, le détail de la TVA par taux et le montant en lettres. La retenue à la source (BRS) ne s’applique qu’aux prestations de services. Vous n’êtes pas assujetti à la TVA ? Un réglage, et la mention « TVA non applicable » remplace la TVA partout.',
  },
  {
    q: 'Je ne suis pas comptable : vais-je m’y retrouver ?',
    r: 'Oui. L’accueil propose six gros boutons (faire un devis, faire une facture, j’ai reçu de l’argent, j’ai dépensé, qui me doit ?, mon argent) et affiche en grand ce qu’on vous doit et ce que vous avez en caisse. Les mots techniques ont une bulle d’aide, et la TVA ou la retenue BRS disparaissent de l’application si elles ne vous concernent pas.',
  },
  {
    q: 'Puis-je suivre plusieurs comptes, Mobile Money et banque ?',
    r: 'Oui : la caisse, chaque compte Wave, Orange Money ou Yas, et chacun de vos comptes bancaires, avec son solde de départ. À chaque paiement par virement, chèque ou Mobile Money, l’argent va sur le bon compte ; si plusieurs sont possibles, l’application vous demande lequel.',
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

function TresorerieExemple() {
  const lignes: [React.ElementType, string, string, string][] = [
    [Banknote, 'Caisse', 'Espèces', '307 120'],
    [Smartphone, 'Wave', '77 ••• •• 00', '405 650'],
    [Smartphone, 'Orange Money', '78 ••• •• 00', '342 000'],
    [Landmark, 'CBAO', 'Compte courant', '1 200 000'],
    [Landmark, 'Ecobank', 'Compte épargne', '550 000'],
  ];
  return (
    <div className="rounded-2xl border border-border bg-card shadow-xl shadow-primary/5 overflow-hidden text-[13px] tabular-nums">
      <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-border">
        <span className="text-xs font-bold text-foreground">Mon argent · aujourd’hui</span>
        <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground">Exemple</span>
      </div>
      <ul className="divide-y divide-border">
        {lignes.map(([Icon, nom, detail, solde]) => (
          <li key={nom} className="flex items-center gap-3 px-4 sm:px-5 py-2.5">
            <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0"><Icon className="w-4 h-4" aria-hidden /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold text-foreground">{nom}</span><span className="block text-[11px] text-muted-foreground">{detail}</span></span>
            <span className="font-bold text-foreground">{solde}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-between px-4 sm:px-5 py-3 font-black text-foreground bg-primary/5"><span>Trésorerie totale</span><span className="text-primary">2 804 770 FCFA</span></div>
    </div>
  );
}

/** Téléphone : l'accueil de l'application, en gros boutons. */
function TelephoneExemple() {
  const boutons: [string, string, React.ElementType][] = [
    ['Faire un devis', 'bg-violet-600', ClipboardList], ['Faire une facture', 'gradient-primary', FilePlus2],
    ['J’ai reçu de l’argent', 'bg-green-600', HandCoins], ['J’ai dépensé', 'bg-amber-500', ShoppingCart],
    ['Qui me doit ?', 'bg-rose-600', BellRing], ['Mon argent', 'bg-sky-600', Wallet],
  ];
  return (
    <div className="mx-auto w-[248px] rounded-[2.2rem] border-[7px] border-foreground/90 bg-background shadow-2xl overflow-hidden" aria-label="L'accueil de G-CRM sur téléphone">
      <div className="flex justify-between px-5 pt-2.5 text-[10px] font-semibold text-foreground"><span>09:41</span><span>●●● 4G</span></div>
      <div className="px-3 pt-3 pb-4">
        <div className="text-[13px] font-black text-foreground">Bonjour Awa 👋</div>
        <div className="mt-2 rounded-xl border border-border bg-card p-2.5">
          <div className="text-[9.5px] text-muted-foreground font-semibold">On vous doit</div>
          <div className="text-[17px] font-black text-rose-600 tabular-nums leading-tight">418 900 FCFA</div>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {[['Dans la caisse', '307 120'], ['Wave / Orange', '747 650']].map(([l, v]) => (
            <div key={l} className="rounded-xl border border-border bg-card p-2">
              <div className="text-[9px] text-muted-foreground font-semibold">{l}</div>
              <div className="text-[12px] font-black text-foreground tabular-nums">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-2.5 text-[10.5px] font-bold text-foreground">Que voulez-vous faire ?</div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {boutons.map(([l, c, Icon]) => (
            <div key={l} className={`${c} text-white rounded-xl p-2 min-h-[58px] flex flex-col justify-between`}>
              <Icon className="w-3.5 h-3.5" aria-hidden />
              <span className="text-[10.5px] font-bold leading-tight">{l}</span>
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
  const [open, setOpen] = useState<number | null>(0);
  const { hash } = useLocation();
  // Retour depuis une page module (/landing#modules) : on rejoint la section demandée
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) requestAnimationFrame(() => el.scrollIntoView());
  }, [hash]);

  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-card focus:px-3 focus:py-2 focus:rounded-lg">Aller au contenu</a>

      <SiteHeader onLanding />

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
              { t: 'Mobile Money et banques', d: 'Wave, Orange Money, Yas, espèces et vos comptes bancaires : un reçu à chaque paiement, un solde par compte.' },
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
            {ETAPES_PUBLIQUES.map(e => (
              <li key={e.slug}>
                <Link to={`/fonctionnement/${e.slug}`}
                  className="group h-full rounded-2xl border border-border bg-card p-5 flex flex-col transition-all hover:border-primary/50 hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <span className="text-sm font-black text-primary tabular-nums">{e.numero}</span>
                  <h3 className="mt-2 text-lg font-black">{e.titre}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{e.resume}</p>
                  <span className="mt-auto pt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">
                    Voir en images <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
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

        {/* Trésorerie */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div>
            <Eyebrow>La trésorerie</Eyebrow>
            <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Votre argent, compte par compte.</h2>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              La caisse, chaque compte Wave, Orange Money ou Yas, et chacun de vos comptes bancaires : chaque paiement
              va sur le bon compte, et vous voyez le solde de chacun sans rien recompter.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm">
              {['Un solde par compte, avec son solde de départ', 'Plusieurs banques ? On vous demande laquelle au paiement', 'Fonds insuffisants signalés avant une dépense'].map(x => (
                <li key={x} className="flex gap-2.5"><Check className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden /><span>{x}</span></li>
              ))}
            </ul>
          </div>
          <TresorerieExemple />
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
            <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {MODULES_PUBLICS.map((m, i) => (
                <li key={m.slug} className={i === 0 ? 'sm:col-span-2' : undefined}>
                  <Link to={`/modules/${m.slug}`}
                    className="group h-full rounded-2xl border border-border bg-background p-5 flex gap-4 transition-all hover:border-primary/50 hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><m.icon className="w-5 h-5" aria-hidden /></span>
                    <span className="flex flex-col">
                      <span className="block font-black">{m.titre}</span>
                      <span className="block mt-1 text-sm text-muted-foreground leading-relaxed">{m.resume}</span>
                      {i === 0 && (
                        <span className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
                          {['Clients', 'Devis', 'Factures', 'Avoirs', 'Reçus', 'Catalogue'].map(x => (
                            <span key={x} className="rounded-full border border-border bg-card px-2.5 py-1 text-[12px] font-semibold text-foreground">{x}</span>
                          ))}
                        </span>
                      )}
                      <span className="mt-auto pt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">
                        Découvrir <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                    </span>
                  </Link>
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
              Facturer au comptoir, encaisser en livraison, vérifier un solde entre deux clients : dès l’ouverture,
              les chiffres du jour et six gros boutons. Rien à télécharger d’une boutique d’applications.
            </p>
            <dl className="mt-8 grid sm:grid-cols-2 gap-6">
              {[
                { icon: HandCoins, t: 'Six gros boutons', d: 'Devis, facture, argent reçu, dépense, qui me doit, mon argent : l’essentiel en un toucher, sans vocabulaire comptable.' },
                { icon: Smartphone, t: 'S’installe en un geste', d: 'Ajoutée à l’écran d’accueil, elle s’ouvre comme une application.' },
                { icon: Fingerprint, t: 'Empreinte ou Face ID', d: 'Verrouillage automatique après 5 minutes sans activité.' },
                { icon: ShieldCheck, t: 'Téléphone, tablette, ordinateur', d: 'Chaque écran est pensé pour sa taille, et le même compte est à jour partout.' },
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
                  {['10 clients', '10 factures et 10 devis par mois', 'Tous les modules, à activer selon vos besoins', 'Encaissements, reçus et trésorerie'].map(t => (
                    <li key={t} className="flex gap-2.5"><Check className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden />{t}</li>
                  ))}
                </ul>
                <Link to="/login?signup=1" className="mt-7 inline-flex items-center justify-center rounded-xl border border-border font-bold py-3 min-h-12 hover:border-primary/60 transition-colors">Créer mon compte</Link>
                <p className="mt-3 text-center text-[12px] text-muted-foreground">Sans carte bancaire · sans limite de durée</p>
              </div>
              <div className="relative rounded-2xl border-2 border-primary bg-background p-6 sm:p-7 flex flex-col shadow-xl shadow-primary/10">
                <span className="absolute -top-3 left-6 rounded-full gradient-primary text-primary-foreground text-[11px] font-bold px-3 py-1">Recommandé</span>
                <h3 className="text-lg font-black">Pro</h3>
                <p className="mt-1 text-sm text-muted-foreground">Pour gérer toute l’activité, sans limite.</p>
                <p className="mt-5"><span className="text-4xl font-black tabular-nums">5&nbsp;000</span> <span className="text-muted-foreground">FCFA / mois</span></p>
                <ul className="mt-6 space-y-2.5 text-sm flex-1">
                  {['Clients, factures et devis illimités', 'PDF à votre en-tête, avec signature', 'Tableau de bord complet', 'Catégories de recettes et dépenses illimitées'].map(t => (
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

      <SiteFooter onLanding />
    </div>
  );
}
