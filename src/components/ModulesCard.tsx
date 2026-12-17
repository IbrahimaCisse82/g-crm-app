import { useState } from 'react';
import { toast } from 'sonner';
import { useApp } from '@/context/AppContext';
import ModulesPicker from '@/components/ModulesPicker';
import { activeModules, type ModuleId } from '@/lib/modules';
import { errorMessage } from '@/lib/errors';

/** Paramètres → Modules : le menu se met à jour dès qu'un module est activé ou désactivé. */
export default function ModulesCard() {
  const { entreprise } = useApp();
  const [saving, setSaving] = useState(false);
  const current = activeModules((entreprise.data as { modules?: string[] | null } | undefined)?.modules);

  const change = async (next: Set<ModuleId>) => {
    setSaving(true);
    try {
      await entreprise.upsert({ modules: [...next] });
      const added = [...next].filter(m => !current.has(m));
      toast.success(added.length ? 'Module activé : il apparaît dans le menu' : 'Module désactivé : il est retiré du menu (vos données sont conservées)');
    } catch (e: unknown) {
      toast.error(errorMessage(e, "Impossible d'enregistrer les modules"));
    }
    setSaving(false);
  };

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
      <div className="px-4 py-3 border-b border-border">
        <h3 className="font-extrabold text-sm text-foreground">Modules</h3>
        <p className="text-xs text-muted-foreground mt-0.5">Choisissez les modules affichés dans le menu. Désactiver un module ne supprime aucune donnée.</p>
      </div>
      <div className="p-4">
        <ModulesPicker value={current} onChange={change} disabled={saving || entreprise.isLoading} />
      </div>
    </div>
  );
}
