import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';

/** Sections de la page d'accueil. Hors de l'accueil, les liens y ramènent (/landing#…). */
const NAV = [
  { id: 'fonctionnement', label: 'Comment ça marche' },
  { id: 'modules', label: 'Modules' },
  { id: 'tarifs', label: 'Tarifs' },
  { id: 'faq', label: 'Questions' },
];

const NavLink = ({ id, onLanding, className, children, onClick }: {
  id: string; onLanding: boolean; className?: string; children: React.ReactNode; onClick?: () => void;
}) => onLanding
  ? <a href={`#${id}`} className={className} onClick={onClick}>{children}</a>
  : <Link to={`/landing#${id}`} className={className} onClick={onClick}>{children}</Link>;

export const Logo = ({ small = false }: { small?: boolean }) => (
  <>
    <span className={`${small ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-xl shadow-primary'} gradient-primary flex items-center justify-center`}>
      <span className={`${small ? 'text-sm' : 'text-lg'} font-black text-primary-foreground`}>G</span>
    </span>
    <span className={`font-black ${small ? '' : 'text-lg'} tracking-tight`}>G-CRM</span>
  </>
);

export function SiteHeader({ onLanding = false }: { onLanding?: boolean }) {
  const [menu, setMenu] = useState(false);
  return (
    <header className="sticky top-0 z-50 bg-background/85 backdrop-blur-md border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to={onLanding ? '/' : '/landing'} className="flex items-center gap-2.5 shrink-0" aria-label="G-CRM — accueil">
          <Logo />
        </Link>
        <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-7 text-sm font-semibold text-muted-foreground">
          {NAV.map(n => <NavLink key={n.id} id={n.id} onLanding={onLanding} className="hover:text-foreground transition-colors">{n.label}</NavLink>)}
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
            {NAV.map(n => (
              <NavLink key={n.id} id={n.id} onLanding={onLanding} onClick={() => setMenu(false)} className="py-3 text-[15px] font-semibold border-b border-border last:border-0">{n.label}</NavLink>
            ))}
          </nav>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Link to="/login" className="inline-flex items-center justify-center rounded-xl border border-border font-semibold py-3">Connexion</Link>
            <Link to="/login?signup=1" className="inline-flex items-center justify-center rounded-xl gradient-primary text-primary-foreground font-bold py-3">Créer mon compte</Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function SiteFooter({ onLanding = false }: { onLanding?: boolean }) {
  return (
    <footer className="border-t border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr] gap-10">
        <div>
          <div className="flex items-center gap-2.5"><Logo small /></div>
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed max-w-sm">
            Factures, encaissements Mobile Money, trésorerie et TVA, pour les TPE et PME d’Afrique de l’Ouest.
            Une solution de GROW HUB SARL, Dakar.
          </p>
          <a href="mailto:g-crm@growhubsenegal.com" className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">g-crm@growhubsenegal.com</a>
        </div>
        <nav aria-label="Produit">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Produit</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {NAV.map(n => <li key={n.id}><NavLink id={n.id} onLanding={onLanding} className="hover:text-primary">{n.label}</NavLink></li>)}
            <li><Link to="/login" className="hover:text-primary">Connexion</Link></li>
          </ul>
        </nav>
        <nav aria-label="Informations légales">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Légal</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/cgu" className="hover:text-primary">Conditions d’utilisation</Link></li>
            <li><Link to="/confidentialite" className="hover:text-primary">Politique de confidentialité</Link></li>
            <li><Link to="/protection-donnees" className="hover:text-primary">Protection des données</Link></li>
            <li><Link to="/suppression-compte" className="hover:text-primary">Supprimer votre compte</Link></li>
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
  );
}
