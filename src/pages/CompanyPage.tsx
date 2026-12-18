import { useState, useEffect, forwardRef, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Upload, Trash2 } from 'lucide-react';
import { useProfile } from '@/hooks/useSupabaseData';
import { formatDate } from '@/lib/formatDate';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import BiometricSettingsCard from '@/components/BiometricSettingsCard';
import SignatureField from '@/components/SignatureField';
import ModulesCard from '@/components/ModulesCard';
import { errorMessage } from '@/lib/errors';
import { companyError } from '@/lib/validation';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import PhoneInput from '@/components/ux/PhoneInput';
import { phoneError, defaultCountry } from '@/lib/phone';
import FiscalChoices from '@/components/FiscalChoices';
import ActiviteChoice from '@/components/ActiviteChoice';
import { activiteOf, type Activite } from '@/lib/activite';
import { COUNTRIES, resolveCountry, penalitesPourPays, type CountryCode } from '@/lib/fiscal';

export default function CompanyPage() {
  const { entreprise } = useApp();
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const co = entreprise.data;
  // Valeurs du formulaire tirées de la fiche enregistrée
  const fromCo = (c: typeof co) => ({
    nom: c?.nom || '',
    adresse: c?.adresse || '',
    telephone: c?.telephone || '',
    email: c?.email || '',
    ninea: c?.ninea || '',
    rccm: c?.rccm || '',
    slogan: c?.slogan || '',
    tva: c?.tva ?? 18,
    assujetti_tva: c?.assujetti_tva !== false && c?.regime_fiscal !== 'Exonéré',
    brs_active: c?.brs_active !== false,
    activite: activiteOf(c) as Activite,
    devise: c?.devise || 'FCFA',
    logo_url: c?.logo_url || '',
    regime_fiscal: c?.regime_fiscal && c.regime_fiscal !== 'Exonéré' ? c.regime_fiscal : 'Réel',
    conditions_paiement_defaut: c?.conditions_paiement_defaut || '',
    penalites_retard_defaut: c?.penalites_retard_defaut || '',
    pays: resolveCountry(c).code as string,
  });
  type CompanyForm = ReturnType<typeof fromCo>;
  const [form, setForm] = useState<CompanyForm>(() => fromCo(co));
  // Dernières valeurs connues de la base : sert à ne réécrire que ce que l'utilisateur a modifié
  const [base, setBase] = useState<CompanyForm>(() => fromCo(co));

  // La fiche a changé ailleurs (autre appareil, logo, signature…) : on reprend les nouvelles valeurs
  // pour chaque champ que l'utilisateur n'a pas touché ici, sans écraser sa saisie en cours.
  useEffect(() => {
    if (!co) return;
    const fresh = fromCo(co);
    setForm(f => {
      const next = { ...f };
      (Object.keys(fresh) as (keyof CompanyForm)[]).forEach(k => { if (f[k] === base[k]) (next as Record<string, unknown>)[k] = fresh[k]; });
      return next;
    });
    setBase(fresh);
  }, [co]); // eslint-disable-line react-hooks/exhaustive-deps

  const idLabel = (COUNTRIES[form.pays as CountryCode] ?? COUNTRIES.SN).idFiscal;

  const uploadLogo = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Veuillez sélectionner une image');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Le fichier est trop volumineux (max 2 Mo)');
      return;
    }

    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${user.id}/logo.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('logos')
        .upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('logos')
        .getPublicUrl(path);

      // Add cache-busting
      const url = `${publicUrl}?t=${Date.now()}`;
      // Enregistré tout de suite : le logo ne dépend pas du bouton « Sauvegarder » du formulaire.
      await entreprise.upsert({ logo_url: url });
      setForm(f => ({ ...f, logo_url: url }));
      toast.success('Logo enregistré : il apparaît sur vos factures, devis, reçus et avoirs');
    } catch (e: unknown) {
      toast.error(errorMessage(e, "Impossible d'envoyer le logo"));
    }
    setUploading(false);
  };

  const removeLogo = async () => {
    try {
      await entreprise.upsert({ logo_url: null });
      setForm(f => ({ ...f, logo_url: '' }));
      toast.success('Logo retiré');
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Impossible de retirer le logo'));
    }
  };

  const save = async () => {
    clearFieldErrors();
    const err = companyError({ nom: form.nom, telephone: form.telephone, email: form.email, ninea: form.ninea, rccm: form.rccm, tva: form.assujetti_tva ? form.tva : 0, devise: form.devise }, idLabel, defaultCountry(form.pays));
    if (err) {
      const labels = { nom: 'Nom entreprise', telephone: 'Téléphone', email: 'Email', ninea: idLabel, rccm: 'RCCM', tva: 'TVA (%)', devise: 'Devise' } as const;
      fieldError(labels[err.field], err.msg);
      return;
    }
    setSaving(true);
    try {
      const { pays, ...rest } = form;
      const hasPaysColumn = !!co && 'pays' in co;
      // Pénalités sénégalaises (COCC) remplacées si l'entreprise est d'un autre pays
      const penalites = penalitesPourPays(rest.penalites_retard_defaut, COUNTRIES[pays as CountryCode] ?? COUNTRIES.SN);
      const all: Record<string, unknown> = { ...rest, penalites_retard_defaut: penalites, ...(hasPaysColumn ? { pays } : {}) };
      // Fiche existante : on n'écrit que les champs modifiés ici (une page restée ouverte n'écrase plus
      // un réglage changé entre-temps, ni le logo ou la signature)
      const changed = co
        ? Object.fromEntries(Object.entries(all).filter(([k, v]) => k === 'penalites_retard_defaut'
            ? v !== co.penalites_retard_defaut && (form.penalites_retard_defaut !== base.penalites_retard_defaut || form.pays !== base.pays)
            : v !== (base as Record<string, unknown>)[k]))
        : all;
      if (Object.keys(changed).length) await entreprise.upsert(changed as never);
      toast.success('Sauvegardé !');
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Erreur'));
    }
    setSaving(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
        <div className="px-4 py-3 border-b border-border">
          <h3 className="font-extrabold text-sm text-foreground">Informations Entreprise</h3>
        </div>
        <div className="p-5">
          <div className="grid gap-3.5">
            {/* Logo upload */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Logo entreprise</label>
              <div className="flex items-center gap-3">
                {form.logo_url ? (
                  <div className="relative group">
                    <img
                      src={form.logo_url}
                      alt="Logo"
                      className="h-16 w-16 object-contain rounded-lg border border-border bg-background"
                    />
                  </div>
                ) : (
                  <div
                    onClick={() => fileRef.current?.click()}
                    className="h-16 w-16 rounded-lg border-2 border-dashed border-border flex items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
                  >
                    <Upload className="h-5 w-5 text-muted-foreground" />
                  </div>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) uploadLogo(file);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="text-xs text-primary font-semibold hover:underline disabled:opacity-50"
                >
                  {uploading ? 'Envoi en cours…' : form.logo_url ? 'Changer' : 'Ajouter un logo'}
                </button>
                {form.logo_url && !uploading && (
                  <button
                    type="button"
                    onClick={removeLogo}
                    className="text-xs text-destructive font-semibold hover:underline"
                  >
                    Retirer
                  </button>
                )}
              </div>
            </div>

            <SignatureField />
            <Field label="Nom entreprise" value={form.nom} onChange={v => setForm({ ...form, nom: v })} />
            <Field label="Adresse" value={form.adresse} onChange={v => setForm({ ...form, adresse: v })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5"><label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Téléphone</label><PhoneInput value={form.telephone} defaultIso={defaultCountry(form.pays || entreprise.data?.pays)} onChange={v => setForm({ ...form, telephone: v })} /></div>
              <Field label="Email" value={form.email} onChange={v => setForm({ ...form, email: v })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={`${idLabel} (identifiant fiscal)`} value={form.ninea} onChange={v => setForm({ ...form, ninea: v })} />
              <Field label="RCCM" value={form.rccm} onChange={v => setForm({ ...form, rccm: v })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Site web / Slogan" value={form.slogan} onChange={v => setForm({ ...form, slogan: v })} />
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Devise</label>
                <select
                  className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary focus:ring-[3px] focus:ring-primary/10 w-full"
                  value={form.devise}
                  onChange={e => setForm({ ...form, devise: e.target.value })}
                >
                  <option>FCFA</option>
                  <option>EUR</option>
                  <option>USD</option>
                  <option>GNF</option>
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Pays (mentions légales des factures)</label>
              <select
                className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary focus:ring-[3px] focus:ring-primary/10 w-full"
                value={form.pays}
                onChange={e => setForm({ ...form, pays: e.target.value })}
              >
                {Object.values(COUNTRIES).map(c => <option key={c.code} value={c.code}>{c.nom}</option>)}
              </select>
            </div>
            <div>
              <span className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">Que vendez-vous ?</span>
              <ActiviteChoice value={form.activite} onChange={a => setForm(f => ({ ...f, activite: a }))} />
            </div>
            <div className="rounded-xl border border-border p-3.5">
              <FiscalChoices tva={form.assujetti_tva} brs={form.brs_active} taux={form.tva}
                onChange={v => setForm(f => ({ ...f, ...v, ...(v.assujetti_tva === true && f.regime_fiscal === 'Exonéré' ? { regime_fiscal: 'Réel' } : {}) }))} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Régime fiscal (DGI)</label>
              <select
                className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary focus:ring-[3px] focus:ring-primary/10 w-full"
                value={form.regime_fiscal}
                onChange={e => setForm({ ...form, regime_fiscal: e.target.value })}
              >
                <option value="Réel">Réel</option>
                <option value="Forfait">Forfait</option>
                <option value="CGU">Contribution Globale Unique (CGU)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Conditions de paiement (par défaut sur factures)</label>
              <textarea
                className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans resize-y min-h-[60px] focus:border-primary w-full"
                value={form.conditions_paiement_defaut}
                onChange={e => setForm({ ...form, conditions_paiement_defaut: e.target.value })}
                placeholder="Ex: Paiement à 30 jours fin de mois. Virement bancaire ou Wave."
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Pénalités de retard (par défaut)</label>
              <textarea
                className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans resize-y min-h-[60px] focus:border-primary w-full"
                value={form.penalites_retard_defaut}
                onChange={e => setForm({ ...form, penalites_retard_defaut: e.target.value })}
              />
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-between gap-3">
            <div className="py-2.5 px-3 bg-primary/10 rounded-lg text-[11.5px] text-primary flex-1">
              ✅ Ces infos apparaîtront sur vos factures PDF
            </div>
            <button onClick={save} disabled={saving} className="gradient-primary text-primary-foreground border-none py-2 px-4 rounded-lg text-xs font-bold shadow-primary hover:-translate-y-px transition-all shrink-0 disabled:opacity-60">
              {saving ? '⏳...' : '💾 Sauvegarder'}
            </button>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-card">
        <div className="px-4 py-3 border-b border-border">
          <h3 className="font-extrabold text-sm text-foreground">Aperçu en-tête facture</h3>
        </div>
        <div className="p-5">
          <div className="bg-card border border-border rounded-lg p-5 font-sans text-[11px]">
            <div className="flex justify-between items-start border-b-2 border-primary pb-2.5 mb-2.5">
              <div className="flex items-start gap-3">
                {form.logo_url && (
                  <img src={form.logo_url} alt="Logo" className="h-12 w-12 object-contain rounded" />
                )}
                <div>
                  <div className="text-lg font-black text-foreground">{form.nom || 'Mon Entreprise'}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{form.slogan}</div>
                </div>
              </div>
              <div className="text-right text-muted-foreground text-[10px] leading-relaxed">
                {form.adresse && <div>{form.adresse}</div>}
                {form.telephone && <div>{form.telephone}</div>}
                {form.email && <div>{form.email}</div>}
              </div>
            </div>
            <div className="text-[9px] text-muted-foreground">
              {idLabel} : <b>{form.ninea || '—'}</b> &nbsp;|&nbsp; RCCM : <b>{form.rccm || '—'}</b> &nbsp;|&nbsp; Devise : <b>{form.devise}</b>
            </div>
          </div>
        </div>
      </div>
      <ModulesCard />
      <BiometricSettingsCard />
      <AccountDeletionCard />
    </div>
  );
}

const Field = forwardRef<HTMLInputElement, { label: string; value: string; onChange: (v: string) => void; type?: string }>(
  ({ label, value, onChange, type = 'text' }, ref) => {
    return (
      <div className="flex flex-col gap-1.5">
        <label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{label}</label>
        <input
          ref={ref}
          type={type}
          value={value}
          onChange={e => onChange(e.target.value)}
          className="bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none font-sans focus:border-primary focus:ring-[3px] focus:ring-primary/10 w-full"
        />
      </div>
    );
  }
);
Field.displayName = 'Field';

function AccountDeletionCard() {
  const profile = useProfile();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const requested = (profile.data as { deletion_requested_at?: string | null } | undefined)?.deletion_requested_at;
  const endDate = requested ? new Date(new Date(requested).getTime() + 30 * 86400000).toISOString() : null;

  const run = async (fn: 'request_account_deletion' | 'cancel_account_deletion') => {
    setBusy(true);
    const { error } = await supabase.rpc(fn);
    setBusy(false);
    if (error) { toast.error("L'opération a échoué. Réessayez."); return; }
    toast.success(fn === 'request_account_deletion' ? 'Suppression programmée dans 30 jours' : 'Suppression annulée');
    profile.update({});
  };

  return (
    <div className="lg:col-span-2 bg-card border border-destructive/40 rounded-xl overflow-hidden shadow-card">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        <Trash2 className="w-4 h-4 text-destructive" />
        <h3 className="font-extrabold text-sm text-foreground">Supprimer mon compte</h3>
      </div>
      <div className="p-5 text-sm text-muted-foreground space-y-3">
        {requested ? (
          <>
            <p className="text-destructive font-semibold">Suppression prévue le {formatDate(endDate!)}.</p>
            <p>Vous pouvez encore changer d'avis jusqu'à cette date.</p>
            <button disabled={busy} onClick={() => run('cancel_account_deletion')} className="py-2 px-4 rounded-lg text-xs font-bold border border-border hover:bg-muted disabled:opacity-60">Annuler la suppression</button>
          </>
        ) : (
          <>
            <p>Vous aurez 30 jours pour changer d'avis. Ensuite, vos informations personnelles seront effacées. Vos factures, reçus et avoirs restent conservés 10 ans, comme l'exige la loi fiscale.</p>
            <button disabled={busy} onClick={() => setConfirm(true)} className="py-2 px-4 rounded-lg text-xs font-bold bg-destructive text-destructive-foreground disabled:opacity-60">Demander la suppression</button>
          </>
        )}
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Supprimer votre compte ?" description="La suppression aura lieu dans 30 jours. Vous pourrez l'annuler d'ici là." onConfirm={() => { setConfirm(false); run('request_account_deletion'); }} />
    </div>
  );
}
