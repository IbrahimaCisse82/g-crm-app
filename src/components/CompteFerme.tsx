import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useSupabaseData';

/**
 * Compte dont la suppression a été menée à terme (30 jours après la demande) :
 * l'application n'est plus accessible. Les pièces fiscales restent conservées 10 ans.
 */
export function CompteFermeGate({ children }: { children: React.ReactNode }) {
  const profile = useProfile();
  const { signOut } = useAuth();
  const ferme = (profile.data as { account_closed_at?: string | null } | undefined)?.account_closed_at;
  if (!ferme) return <>{children}</>;
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-7 text-center shadow-card">
        <h1 className="text-xl font-black text-foreground">Ce compte a été supprimé</h1>
        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
          La suppression demandée a été effectuée. Les informations personnelles ont été effacées ;
          les factures, reçus et avoirs émis sont conservés 10 ans, comme l’exige la loi.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={() => signOut()} className="h-11 rounded-xl gradient-primary text-primary-foreground font-bold">Se déconnecter</button>
          <p className="text-xs text-muted-foreground pt-1">Une question ? g-crm@growhubsenegal.com</p>
        </div>
      </div>
    </div>
  );
}
