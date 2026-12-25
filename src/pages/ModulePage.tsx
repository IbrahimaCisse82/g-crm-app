import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Maximize2, X } from 'lucide-react';
import { SiteHeader, SiteFooter } from '@/components/site/SiteChrome';
import { MODULES_PUBLICS, ETAPES_PUBLIQUES, moduleParSlug, type Capture } from '@/content/modules';

const src = (fichier: string, format: 'desktop' | 'mobile') => `/modules/${fichier}-${format}.webp`;

type Zoom = { src: string; alt: string; format: 'desktop' | 'mobile' } | null;

/** Fenêtre de navigateur autour d'une capture ordinateur. */
function CadreOrdinateur({ c, onZoom, priority = false }: { c: Capture; onZoom: (z: Zoom) => void; priority?: boolean }) {
  return (
    <button type="button" onClick={() => onZoom({ src: src(c.fichier, 'desktop'), alt: c.legende, format: 'desktop' })}
      className="group relative block w-full text-left rounded-xl sm:rounded-2xl border border-border bg-card shadow-xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      aria-label={`Agrandir : ${c.legende}`}>
      <span className="flex items-center gap-1.5 px-3 h-7 sm:h-9 border-b border-border bg-muted/60" aria-hidden>
        <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#ff5f57]" />
        <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#febc2e]" />
        <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-[#28c840]" />
      </span>
      <img src={src(c.fichier, 'desktop')} alt={c.legende} width={1280} height={800}
        loading={priority ? 'eager' : 'lazy'} decoding="async" className="block w-full h-auto" />
      <span className="absolute top-10 sm:top-12 right-3 inline-flex items-center gap-1.5 rounded-lg bg-foreground/80 text-background text-xs font-semibold px-2.5 py-1.5 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden>
        <Maximize2 className="w-3.5 h-3.5" /> Agrandir
      </span>
    </button>
  );
}

/** Téléphone autour d'une capture mobile. */
function CadreTelephone({ c, onZoom, className = '', priority = false }: { c: Capture; onZoom: (z: Zoom) => void; className?: string; priority?: boolean }) {
  return (
    <button type="button" onClick={() => onZoom({ src: src(c.fichier, 'mobile'), alt: c.legende, format: 'mobile' })}
      className={`block rounded-[2.2rem] border-[9px] border-[hsl(222,47%,11%)] bg-[hsl(222,47%,11%)] shadow-2xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${className}`}
      aria-label={`Agrandir : ${c.legende}`}>
      <img src={src(c.fichier, 'mobile')} alt={c.legende} width={390} height={844}
        loading={priority ? 'eager' : 'lazy'} decoding="async" className="block w-full h-auto rounded-[1.6rem]" />
    </button>
  );
}

/** Une capture : ordinateur sur grand écran, téléphone sur petit écran quand les deux existent. */
function Ecran({ c, onZoom, priority = false }: { c: Capture; onZoom: (z: Zoom) => void; priority?: boolean }) {
  const d = c.formats.includes('desktop');
  const m = c.formats.includes('mobile');
  return (
    <figure>
      {d && m ? (
        <>
          <div className="hidden md:block relative pr-0 lg:pr-24">
            <CadreOrdinateur c={c} onZoom={onZoom} priority={priority} />
            <CadreTelephone c={c} onZoom={onZoom} className="hidden lg:block absolute -bottom-10 right-0 w-[190px]" />
          </div>
          <CadreTelephone c={c} onZoom={onZoom} priority={priority} className="md:hidden mx-auto w-full max-w-[290px]" />
        </>
      ) : d ? (
        <CadreOrdinateur c={c} onZoom={onZoom} priority={priority} />
      ) : (
        <CadreTelephone c={c} onZoom={onZoom} priority={priority} className="mx-auto w-full max-w-[290px]" />
      )}
      <figcaption className={`text-sm text-muted-foreground text-center ${d && m ? 'mt-5 lg:mt-14' : 'mt-5'}`}>{c.legende}</figcaption>
    </figure>
  );
}

function Agrandissement({ zoom, onClose }: { zoom: Zoom; onClose: () => void }) {
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [zoom, onClose]);
  if (!zoom) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={zoom.alt} onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-8 animate-in fade-in">
      <button type="button" onClick={onClose} aria-label="Fermer" autoFocus
        className="absolute top-3 right-3 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center">
        <X className="w-5 h-5" />
      </button>
      <img src={zoom.src} alt={zoom.alt} onClick={e => e.stopPropagation()}
        className={`max-h-full w-auto rounded-xl shadow-2xl ${zoom.format === 'desktop' ? 'max-w-full' : 'max-w-[420px]'}`} />
    </div>
  );
}

/** Page de présentation d'un module (/modules/:slug) ou d'une étape de « Comment ça marche » (/fonctionnement/:slug). */
export default function ModulePage({ kind = 'module' }: { kind?: 'module' | 'etape' }) {
  const { slug } = useParams();
  const etape = kind === 'etape';
  const liste = etape ? ETAPES_PUBLIQUES : MODULES_PUBLICS;
  const base = etape ? '/fonctionnement' : '/modules';
  const ancre = etape ? '/landing#fonctionnement' : '/landing#modules';
  const mod = liste.find(m => m.slug === slug);
  const [zoom, setZoom] = useState<Zoom>(null);
  const fermer = useCallback(() => setZoom(null), []);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (mod) document.title = `${mod.titre} — G-CRM`;
    return () => { document.title = 'G-CRM — Factures, Mobile Money et TVA pour TPE et PME d’Afrique de l’Ouest'; };
  }, [mod]);

  if (!mod) return <Navigate to={ancre} replace />;

  const [principale, ...autres] = mod.captures;
  const idx = liste.findIndex(m => m.slug === mod.slug);
  const suivant = liste[idx + 1];

  return (
    <div className="min-h-screen bg-background text-foreground antialiased">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-card focus:px-3 focus:py-2 focus:rounded-lg">Aller au contenu</a>
      <SiteHeader />

      <main id="contenu">
        {/* En-tête du module */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(60%_60%_at_80%_0%,hsl(var(--primary)/0.12),transparent)]" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-10 sm:pb-14">
            <nav aria-label="Fil d’Ariane" className="text-sm text-muted-foreground">
              <ol className="flex items-center gap-1.5 flex-wrap">
                <li><Link to="/landing" className="inline-block py-2.5 -my-2.5 hover:text-foreground">Accueil</Link></li>
                <li aria-hidden><ChevronRight className="w-3.5 h-3.5" /></li>
                <li><Link to={ancre} className="inline-block py-2.5 -my-2.5 hover:text-foreground">{etape ? 'Comment ça marche' : 'Modules'}</Link></li>
                <li aria-hidden><ChevronRight className="w-3.5 h-3.5" /></li>
                <li aria-current="page" className="font-semibold text-foreground">{mod.titre}</li>
              </ol>
            </nav>

            <div className="mt-8 sm:mt-10 max-w-3xl">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="w-11 h-11 rounded-xl gradient-primary text-primary-foreground flex items-center justify-center shadow-primary">
                  <mod.icon className="w-5 h-5" aria-hidden />
                </span>
                <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-primary">
                  {etape ? `Étape ${mod.numero} · ${mod.titre}` : `Module ${mod.titre}`}
                </span>
                {!etape && (
                  <span className="rounded-full border border-primary/30 bg-primary/10 text-primary text-[11px] font-bold px-2.5 py-1">
                    {mod.inclus ? 'Toujours inclus' : 'À activer selon vos besoins'}
                  </span>
                )}
              </div>
              <h1 className="mt-5 text-[2rem] leading-[1.1] sm:text-5xl font-black tracking-tight">{mod.accroche}</h1>
              <p className="mt-5 text-base sm:text-lg text-muted-foreground leading-relaxed">{mod.intro}</p>
              <div className="mt-7 flex flex-col sm:flex-row gap-3">
                <Link to="/login?signup=1"
                  className="inline-flex items-center justify-center gap-2 rounded-xl gradient-primary text-primary-foreground font-bold shadow-primary px-6 py-3.5 min-h-12 hover:-translate-y-0.5 transition-transform">
                  Créer mon compte gratuit <ArrowRight className="w-4 h-4" aria-hidden />
                </Link>
                <Link to={ancre}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card font-semibold px-6 py-3.5 min-h-12 hover:bg-muted transition-colors">
                  <ArrowLeft className="w-4 h-4" aria-hidden /> {etape ? 'Toutes les étapes' : 'Tous les modules'}
                </Link>
              </div>
            </div>

            <div className="mt-12 sm:mt-14">
              <Ecran c={principale} onZoom={setZoom} priority />
            </div>
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Captures réelles de l’application, réalisées avec des données fictives.
            </p>
          </div>
        </section>

        {/* Ce que fait le module */}
        <section className="bg-card/50 border-y border-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-primary">{etape ? 'Comment ça se passe' : 'Ce que fait le module'}</p>
            <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight max-w-2xl">{mod.titre}, dans le détail.</h2>
            <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
              {mod.points.map(p => (
                <li key={p.titre} className="flex gap-3">
                  <span className="mt-0.5 w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0"><Check className="w-3.5 h-3.5" aria-hidden /></span>
                  <span>
                    <span className="block font-bold">{p.titre}</span>
                    <span className="block mt-1 text-sm text-muted-foreground leading-relaxed">{p.texte}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Autres écrans */}
        {autres.length > 0 && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-primary">À l’écran</p>
            <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">{etape ? 'D’autres écrans de cette étape.' : 'D’autres vues du module.'}</h2>
            <div className={`mt-10 grid gap-14 ${autres.every(c => c.formats.length === 1 && c.formats[0] === 'mobile') ? 'sm:grid-cols-2' : ''}`}>
              {autres.map(c => <Ecran key={c.fichier} c={c} onZoom={setZoom} />)}
            </div>
          </section>
        )}

        {/* Liens avec les autres modules */}
        <section className={`${autres.length > 0 ? 'border-t border-border' : ''}`}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] text-primary">{etape ? 'Les modules concernés' : 'Avec les autres modules'}</p>
            <h2 className="mt-3 text-2xl sm:text-4xl font-black tracking-tight">Une seule saisie, partout à jour.</h2>
            <ul className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {mod.liens.map(l => {
                const cible = moduleParSlug(l.slug);
                if (!cible) return null;
                return (
                  <li key={l.slug}>
                    <Link to={`/modules/${cible.slug}`}
                      className="group h-full rounded-2xl border border-border bg-card p-5 flex gap-4 transition-all hover:border-primary/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                      <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><cible.icon className="w-5 h-5" aria-hidden /></span>
                      <span>
                        <span className="flex items-center gap-1 font-black">{cible.titre} <ArrowRight className="w-4 h-4 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
                        <span className="block mt-1 text-sm text-muted-foreground leading-relaxed">{l.texte}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <nav aria-label={etape ? 'Toutes les étapes' : 'Tous les modules'} className="mt-12">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{etape ? 'Toutes les étapes' : 'Tous les modules'}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {liste.map(m => (
                  <li key={m.slug}>
                    <Link to={`${base}/${m.slug}`} aria-current={m.slug === mod.slug ? 'page' : undefined}
                      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors ${m.slug === mod.slug ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary/50 hover:text-primary'}`}>
                      <m.icon className="w-4 h-4" aria-hidden /> {m.numero ? `${m.numero} · ` : ''}{m.titre}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </section>

        {/* Appel final */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
          <div className="rounded-3xl gradient-primary text-primary-foreground px-6 py-12 sm:px-14 sm:py-14 grid lg:grid-cols-[1fr_auto] gap-8 items-center">
            <div>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight">{etape ? 'Essayez par vous-même.' : `Essayez le module ${mod.titre}.`}</h2>
              <p className="mt-3 text-primary-foreground/85 max-w-xl leading-relaxed">
                Gratuit pour démarrer, sans carte bancaire. Pro est offert à tous jusqu’au 31 mars 2027.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row lg:flex-col gap-3">
              <Link to="/login?signup=1" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-[hsl(168,100%,26%)] font-bold px-7 py-3.5 min-h-12 shadow-lg hover:-translate-y-0.5 transition-transform">
                Créer mon compte gratuit <ArrowRight className="w-4 h-4" aria-hidden />
              </Link>
              <Link to={suivant ? `${base}/${suivant.slug}` : etape ? '/landing#modules' : `${base}/${liste[0].slug}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/40 font-semibold px-7 py-3.5 min-h-12 hover:bg-white/10 transition-colors">
                {suivant ? `${etape ? 'Étape suivante' : 'Module suivant'} : ${suivant.titre}` : etape ? 'Découvrir les modules' : `Revenir au module ${liste[0].titre}`}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <Agrandissement zoom={zoom} onClose={fermer} />
    </div>
  );
}
