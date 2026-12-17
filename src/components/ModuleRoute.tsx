import { Navigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { activeModules, type ModuleId } from '@/lib/modules';

/** Écran d'un module désactivé : retour au tableau de bord (l'utilisateur peut l'activer dans Paramètres). */
export default function ModuleRoute({ module, children }: { module: ModuleId; children: React.ReactNode }) {
  const { entreprise } = useApp();
  if (entreprise.isLoading) return null;
  const mods = activeModules((entreprise.data as { modules?: string[] | null } | undefined)?.modules);
  return mods.has(module) ? <>{children}</> : <Navigate to="/" replace />;
}
