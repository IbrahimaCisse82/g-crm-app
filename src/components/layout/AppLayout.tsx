import React from 'react';
import { useApp } from '@/context/AppContext';
import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, FileText, ClipboardList, Users, Menu, Wallet } from 'lucide-react';
import { activeModules } from '@/lib/modules';
import AppSidebar from './AppSidebar';
import NotificationBell from '@/components/NotificationBell';
import { GlobalSearch } from '@/components/ux/GlobalSearch';
import { fiscalOptions } from '@/lib/fiscalOptions';
import { activiteOf, catalogueLabel } from '@/lib/activite';
import { useOverdueNotifications } from '@/hooks/useOverdueNotifications';
import { useRappelsNatifs } from '@/lib/rappelsNatifs';

const sectionTitles: Record<string, string> = {
  dashboard: 'Tableau de bord',
  clients: 'Clients',
  factures: 'Factures',
  devis: 'Devis',
  produits: 'Produits & Services',
  depenses: 'Dépenses',
  relances: 'Relances',
  fournisseurs: 'Fournisseurs',
  achats: "Factures d'achat",
  stock: 'Stock & inventaire',
  rapports: 'Rapports & TVA',
  journal: 'Journal',
  caisse: 'Caisse & comptes',
  entreprise: 'Entreprise & modules',
  abonnement: 'Abonnement',
  archives: 'Archives & Données',
  recus: 'Reçus',
  avoirs: 'Avoirs',
  admin: 'Backoffice',
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { currentSection, setSidebarOpen, factures, cliName, fmt, entreprise } = useApp();
  // Sans TVA : « Rapports » tout court
  const titleOf = (s: string) => (s === 'rapports' && !fiscalOptions(entreprise.data).tva ? 'Rapports'
    : s === 'produits' ? catalogueLabel(activiteOf(entreprise.data)) : sectionTitles[s]);
  const depensesOn = activeModules((entreprise.data as { modules?: string[] | null } | undefined)?.modules).has('depenses');
  const navigate = useNavigate();
  // Browser push notifications for overdue invoices
  useOverdueNotifications({ factures: factures.data, enabled: !factures.isLoading, cliName, fmt });
  // Application iPhone : rappels d'échéance programmés sur l'appareil
  useRappelsNatifs(factures.data, !factures.isLoading, cliName, fmt, navigate);

  return (
    <div className="flex min-h-screen">
      <AppSidebar />

      {/* Barre du haut (mobile) : le bouton ☰ ouvre le menu complet (tous les écrans) */}
      <div className="fixed top-0 left-0 right-0 h-[calc(56px+env(safe-area-inset-top))] bg-card border-b border-border flex items-center justify-between px-4 z-40 shadow-card lg:hidden pt-[env(safe-area-inset-top)]">
        <span className="font-black text-lg text-primary tracking-tight truncate">{titleOf(currentSection) || 'G-CRM'}</span>
        <div className="flex items-center gap-1.5">
          <GlobalSearch compact />
          <NotificationBell />
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Ouvrir le menu"
            className="hidden w-11 h-11 rounded-lg bg-background border border-border items-center justify-center hover:border-primary transition-all"
          >
            <Menu className="w-5 h-5 text-foreground" />
          </button>
        </div>
      </div>

      <div className="lg:ml-[252px] flex-1 flex flex-col min-w-0 min-h-screen pt-[calc(56px+env(safe-area-inset-top))] lg:pt-[env(safe-area-inset-top)]">
        <div className="hidden lg:flex h-14 bg-card border-b border-border items-center px-6 sticky top-0 z-30 gap-3 shadow-card shrink-0">
          <h2 className="font-extrabold text-base flex-1 text-foreground tracking-tight">{titleOf(currentSection)}</h2>
          <GlobalSearch />
          <NotificationBell />
        </div>

        <div className="app-content flex-1 min-w-0 p-3 sm:p-4 lg:p-6 pb-24 lg:pb-6">
          {children}
        </div>
      </div>

      {/* Barre du bas (mobile) : 5 entrées lisibles ; « Menu » ouvre tous les autres écrans */}
      <nav aria-label="Navigation principale" className="fixed bottom-0 left-0 right-0 bg-card border-t border-border z-40 shadow-[0_-2px_20px_rgba(0,0,0,0.12)] lg:hidden pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-stretch h-[62px]">
          {([
            { path: '/', Icon: LayoutDashboard, label: 'Accueil', section: 'dashboard' },
            { path: '/factures', Icon: FileText, label: 'Factures', section: 'factures' },
            depensesOn
              ? { path: '/depenses', Icon: Wallet, label: 'Dépenses', section: 'depenses' }
              : { path: '/devis', Icon: ClipboardList, label: 'Devis', section: 'devis' },
            { path: '/clients', Icon: Users, label: 'Clients', section: 'clients' },
          ]).map(({ path, Icon, label, section }) => {
            const active = currentSection === section;
            return (
              <button
                key={path}
                type="button"
                onClick={() => navigate(path)}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 flex flex-col items-center justify-center gap-1 bg-transparent font-sans transition-colors ${active ? 'text-primary' : 'text-muted-foreground'}`}
              >
                <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.4 : 2} />
                <span className={`text-[11.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex-1 flex flex-col items-center justify-center gap-1 bg-transparent font-sans text-muted-foreground"
          >
            <Menu className="w-[22px] h-[22px]" />
            <span className="text-[11.5px] leading-none font-medium">Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
