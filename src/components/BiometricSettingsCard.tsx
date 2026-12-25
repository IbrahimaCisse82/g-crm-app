import { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Trash2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { registerBiometric, isPlatformAuthenticatorAvailable, friendlyDeviceLabel, nativeBiometricEnabled, disableNativeBiometric } from '@/lib/webauthn';
import { isNativeApp } from '@/lib/native';
import { formatDate } from '@/lib/formatDate';
import { ConfirmDialog } from '@/components/ConfirmDialog';

/** Les anciens enregistrements stockaient l'user-agent brut : on l'affiche lisiblement. */
const readableLabel = (l: string | null) =>
  !l ? 'Appareil' : /Mozilla\/|AppleWebKit|Gecko\//.test(l) ? friendlyDeviceLabel(l) : l;

interface Credential {
  id: string;
  device_label: string | null;
  created_at: string;
  last_used_at: string | null;
}

/**
 * Paramètres → connexion biométrique (empreinte, Face ID, Windows Hello).
 * L'activation exige le mot de passe, même connecté : une session laissée ouverte
 * ne doit pas suffire à enregistrer l'empreinte d'un tiers.
 */
export default function BiometricSettingsCard() {
  const { user } = useAuth();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [creds, setCreds] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [toRemove, setToRemove] = useState<Credential | null>(null);
  // Application iPhone : Face ID natif, un seul interrupteur pour cet appareil
  const natif = isNativeApp();
  const [natifActif, setNatifActif] = useState(false);
  const [confirmerArret, setConfirmerArret] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    if (isNativeApp()) {
      setNatifActif(await nativeBiometricEnabled());
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('webauthn_credentials')
      .select('id, device_label, created_at, last_used_at')
      .order('created_at', { ascending: false });
    if (!error) setCreds((data as Credential[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    isPlatformAuthenticatorAvailable().then(setAvailable);
    load();
  }, [load]);

  const activate = async () => {
    if (!password.trim() || !user?.email) {
      toast.error('Saisissez votre mot de passe');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: user.email, password });
      if (error) {
        toast.error('Mot de passe incorrect');
        return;
      }
      await registerBiometric();
      toast.success(natif ? 'Face ID activé sur cet appareil' : 'Connexion biométrique activée sur cet appareil');
      setPassword('');
      setAskPassword(false);
      await load();
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string };
      if (e?.name === 'NotAllowedError') toast.error('Activation annulée');
      else if (e?.name === 'InvalidStateError') toast.error('Cet appareil est déjà enregistré');
      else toast.error(e?.message || "Impossible d'activer la biométrie");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: Credential) => {
    const { error } = await supabase.from('webauthn_credentials').delete().eq('id', c.id);
    if (error) toast.error('Suppression impossible');
    else {
      toast.success('Appareil retiré');
      await load();
    }
  };

  return (
    <div className="lg:col-span-2 bg-card border border-border rounded-xl overflow-hidden shadow-card">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        <Fingerprint className="w-4 h-4 text-primary" />
        <h3 className="font-extrabold text-sm text-foreground">Connexion biométrique</h3>
      </div>
      <div className="p-5 text-sm text-muted-foreground space-y-4">
        <p>
          {natif
            ? "Rouvrez G-CRM avec Face ID ou Touch ID au lieu de saisir votre mot de passe. La reconnaissance se fait sur l'appareil : G-CRM ne reçoit jamais votre visage ni votre empreinte."
            : "Déverrouillez G-CRM avec votre empreinte digitale, Face ID ou Windows Hello au lieu de saisir votre mot de passe. L'empreinte reste sur votre appareil : G-CRM ne la reçoit jamais."}
        </p>

        {available === false && (
          <p className="py-2.5 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs">
            {natif
              ? "Face ID ou Touch ID n'est pas configuré sur cet appareil. Activez-le dans Réglages → Face ID et code."
              : 'Cet appareil ou ce navigateur ne propose pas de lecteur biométrique. Essayez depuis votre téléphone ou avec Chrome, Edge ou Safari.'}
          </p>
        )}

        {available && !askPassword && !(natif && natifActif) && (
          <button
            type="button"
            onClick={() => setAskPassword(true)}
            className="gradient-primary text-primary-foreground py-2 px-4 rounded-lg text-xs font-bold shadow-primary inline-flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" /> {natif ? 'Activer Face ID' : 'Activer sur cet appareil'}
          </button>
        )}

        {available && askPassword && (
          <form
            className="flex flex-col sm:flex-row gap-2 sm:items-end"
            onSubmit={e => { e.preventDefault(); void activate(); }}
          >
            <div className="flex flex-col gap-1.5 flex-1">
              <label htmlFor="bio-pwd" className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Confirmez votre mot de passe</label>
              <input
                id="bio-pwd"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none focus:border-primary w-full"
              />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setAskPassword(false); setPassword(''); }} className="py-2.5 px-4 rounded-lg text-xs font-bold border border-border hover:bg-muted">
                Annuler
              </button>
              <button type="submit" disabled={busy} className="gradient-primary text-primary-foreground py-2.5 px-4 rounded-lg text-xs font-bold disabled:opacity-60">
                {busy ? 'Activation…' : 'Continuer'}
              </button>
            </div>
          </form>
        )}

        {natif && !loading && natifActif && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-border rounded-lg px-3 py-2.5">
            <div className="text-foreground text-xs font-semibold">Face ID est activé sur cet appareil</div>
            <button type="button" onClick={() => setConfirmerArret(true)} className="min-h-[44px] py-2 px-4 rounded-lg text-xs font-bold border border-border hover:border-destructive hover:text-destructive">
              Désactiver
            </button>
          </div>
        )}

        {!natif && <div>
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2">Appareils enregistrés</div>
          {loading ? (
            <p className="text-xs">Chargement…</p>
          ) : creds.length === 0 ? (
            <p className="text-xs">Aucun appareil. La connexion biométrique est désactivée.</p>
          ) : (
            <ul className="divide-y divide-border border border-border rounded-lg">
              {creds.map(c => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-foreground text-xs font-semibold truncate">{readableLabel(c.device_label)}</div>
                    <div className="text-[11px]">
                      Ajouté le {formatDate(c.created_at)}
                      {c.last_used_at ? ` · dernière utilisation le ${formatDate(c.last_used_at)}` : ' · jamais utilisé'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToRemove(c)}
                    className="shrink-0 p-2 rounded-md border border-border hover:border-destructive hover:text-destructive"
                    aria-label={`Retirer ${readableLabel(c.device_label)}`}
                    title="Retirer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>}
      </div>
      <ConfirmDialog
        open={confirmerArret}
        onOpenChange={setConfirmerArret}
        title="Désactiver Face ID ?"
        description="Vous devrez saisir votre mot de passe pour déverrouiller G-CRM sur cet appareil."
        onConfirm={() => { setConfirmerArret(false); void disableNativeBiometric().then(load); toast.success('Face ID désactivé'); }}
      />
      <ConfirmDialog
        open={!!toRemove}
        onOpenChange={o => !o && setToRemove(null)}
        title="Retirer cet appareil ?"
        description="Vous devrez saisir votre mot de passe pour déverrouiller G-CRM sur cet appareil."
        onConfirm={() => { const c = toRemove; setToRemove(null); if (c) void remove(c); }}
      />
    </div>
  );
}
