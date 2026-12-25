import React, { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Lock, Fingerprint, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import {
  verifyBiometric,
  registerBiometric,
  hasRegisteredBiometric,
  isPlatformAuthenticatorAvailable,
} from '@/lib/webauthn';
import { isNativeApp } from '@/lib/native';
import { clearLastAccount } from '@/lib/lastAccount';
import { clearLockFlag } from '@/hooks/useInactivityTimer';

interface LockScreenProps {
  onUnlock: () => void;
}

export default function LockScreen({ onUnlock }: LockScreenProps) {
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [platformAvailable, setPlatformAvailable] = useState(false);
  const [hasCredential, setHasCredential] = useState(false);
  const [checked, setChecked] = useState(false);
  const [registering, setRegistering] = useState(false);

  useEffect(() => {
    (async () => {
      const available = await isPlatformAuthenticatorAvailable();
      setPlatformAvailable(available);
      if (available) {
        const has = await hasRegisteredBiometric();
        setHasCredential(has);
      }
      setChecked(true);
    })();
  }, []);

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || !user?.email) return;
    setLoading(true);
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { error } = await supabase.auth.signInWithPassword({
        email: user.email,
        password,
      });
      if (error) {
        toast.error('Mot de passe incorrect');
      } else {
        setPassword('');
        onUnlock();
      }
    } catch {
      toast.error('Erreur de connexion');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricUnlock = async () => {
    try {
      await verifyBiometric();
      onUnlock();
    } catch (err: any) {
      if (err?.name === 'NotAllowedError') {
        // Annulée, expirée, ou aucune empreinte enregistrée dans CE navigateur
        toast.error(isNativeApp()
          ? 'Face ID annulé ou non reconnu. Réessayez ou saisissez votre mot de passe.'
          : "Empreinte non reconnue sur ce navigateur. Saisissez votre mot de passe (vous pourrez activer l'empreinte ici ensuite).");
        (document.querySelector('input[type="password"]') as HTMLInputElement | null)?.focus();
      } else {
        toast.error(err?.message || 'Authentification biométrique échouée');
      }
    }
  };

  // Activer la biométrie depuis l'écran verrouillé exige le mot de passe : sinon n'importe qui
  // devant l'appareil pourrait enregistrer sa propre empreinte puis déverrouiller la session.
  const handleRegister = async () => {
    if (!password.trim() || !user?.email) {
      toast.error("Saisissez d'abord votre mot de passe pour activer la biométrie");
      return;
    }
    setRegistering(true);
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { error: pwdError } = await supabase.auth.signInWithPassword({ email: user.email, password });
      if (pwdError) {
        toast.error('Mot de passe incorrect');
        return;
      }
      await registerBiometric();
      setHasCredential(true);
      setPassword('');
      toast.success('Empreinte enregistrée — vous pouvez désormais déverrouiller sans mot de passe');
      onUnlock();
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string };
      if (e?.name === 'NotAllowedError') toast.error('Enregistrement annulé');
      else toast.error(e?.message || "Impossible d'enregistrer l'empreinte");
    } finally {
      setRegistering(false);
    }
  };

  const displayName = user?.user_metadata?.full_name || user?.email || '';
  const initials = displayName
    .split(' ')
    .map((w: string) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const rawFirst = (user?.user_metadata?.full_name || '').split(' ')[0] || (user?.email || '').split('@')[0];
  // « IBRAHIMA » → « Ibrahima »
  const firstName = rawFirst ? rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1).toLowerCase() : '';
  const canBio = checked && platformAvailable && hasCredential;

  const otherAccount = async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    await supabase.auth.signOut();
    clearLastAccount();
    clearLockFlag();
    window.location.replace('/login');
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center gradient-auth p-4">
      <div className="bg-card rounded-2xl p-7 sm:p-9 w-full max-w-[400px] shadow-2xl flex flex-col items-center gap-5 animate-in fade-in duration-300">
        <div className="w-[72px] h-[72px] rounded-full gradient-primary flex items-center justify-center shadow-primary">
          <span className="text-2xl font-black text-primary-foreground">{initials || '?'}</span>
        </div>

        <div className="text-center min-w-0 w-full">
          <p className="text-xl font-black text-foreground">Bon retour{firstName ? `, ${firstName}` : ''} 👋</p>
          <p className="text-sm text-muted-foreground truncate mt-0.5">{user?.email}</p>
        </div>

        {canBio && (
          <button
            onClick={handleBiometricUnlock}
            className="w-full h-12 gradient-primary rounded-xl text-primary-foreground text-[15px] font-bold shadow-primary flex items-center justify-center gap-2"
          >
            <Fingerprint className="w-5 h-5 shrink-0" /> <span className="truncate">{isNativeApp() ? 'Face ID' : 'Empreinte / Face ID'}</span>
          </button>
        )}
        {canBio && <div className="text-xs text-muted-foreground -my-2">ou avec votre mot de passe</div>}

        <form onSubmit={handlePasswordUnlock} className="w-full space-y-3">
          <div className="relative">
            <Input
              type={showPassword ? 'text' : 'password'}
              placeholder="Mot de passe"
              aria-label="Mot de passe"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-10 h-12"
              autoFocus={!canBio}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <Button type="submit" variant={canBio ? 'outline' : 'default'} className="w-full h-12" disabled={loading || !password.trim()}>
            {loading ? 'Vérification...' : 'Se connecter'}
          </Button>
        </form>

        {checked && platformAvailable && !hasCredential && (
          <Button variant="outline" size="sm" onClick={handleRegister} disabled={registering} className="gap-2">
            <ShieldCheck className="w-4 h-4" />
            {registering ? 'Configuration…' : 'Activer l’empreinte / Face ID (mot de passe requis)'}
          </Button>
        )}

        <button onClick={otherAccount} className="text-sm text-primary font-semibold hover:underline">
          Utiliser un autre compte
        </button>

        <p className="text-[11px] text-muted-foreground text-center">
          <Lock className="w-3 h-3 inline -mt-0.5 mr-1" />Verrouillage automatique après 5 min d'inactivité
        </p>
      </div>
    </div>
  );
}
