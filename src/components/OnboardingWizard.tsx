import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useProfile } from '@/hooks/useSupabaseData';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Building2, Receipt, Rocket, Check, ArrowRight, ArrowLeft } from 'lucide-react';
import { REGIMES_FISCAUX } from '@/types';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/errors';
import { companyError } from '@/lib/validation';
import { fieldError, clearFieldErrors } from '@/lib/fieldError';
import ModulesPicker from '@/components/ModulesPicker';
import PhoneInput from '@/components/ux/PhoneInput';
import { defaultCountry } from '@/lib/phone';
import FiscalChoices from '@/components/FiscalChoices';
import ActiviteChoice from '@/components/ActiviteChoice';
import { modulesPourActivite, type Activite } from '@/lib/activite';
import { ACTIVABLE, type ModuleId } from '@/lib/modules';

const STEPS = ['Bienvenue', 'Entreprise', 'Fiscalité', 'Modules', 'C\'est parti'];

export default function OnboardingWizard() {
  const { entreprise, userName } = useApp();
  const profile = useProfile();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [modules, setModules] = useState<Set<ModuleId>>(new Set(ACTIVABLE));
  const [activite, setActivite] = useState<Activite>('mixte');
  const [form, setForm] = useState({
    nom: '',
    telephone: '',
    adresse: '',
    ninea: '',
    rccm: '',
    regime_fiscal: 'Réel',
    tva: 18,
    assujetti_tva: true,
    brs_active: true,
    devise: 'FCFA',
    conditions_paiement_defaut: 'Paiement à 30 jours',
    penalites_retard_defaut: 'Pénalités de retard : 1,5 % par mois de retard',
  });

  const needsOnboarding = !profile.isLoading && !!profile.data && profile.data.onboarding_completed === false;
  // Entreprise déjà configurée (nom + au moins une coordonnée) : pas d'assistant, on marque l'onboarding comme fait
  const alreadyConfigured = !entreprise.isLoading && !!entreprise.data?.nom &&
    !!(entreprise.data.adresse || entreprise.data.telephone || entreprise.data.ninea || entreprise.data.rccm);
  const autoCompleted = useRef(false);
  useEffect(() => {
    if (needsOnboarding && alreadyConfigured && !autoCompleted.current) {
      autoCompleted.current = true;
      profile.update({ onboarding_completed: true }).catch(() => { autoCompleted.current = false; });
    }
  }, [needsOnboarding, alreadyConfigured, profile]);

  const open = needsOnboarding && !entreprise.isLoading && !alreadyConfigured;
  if (!open) return null;

  const initialNom = form.nom || entreprise.data?.nom || '';
  const set = (k: keyof typeof form, v: string | number | boolean) => setForm(f => ({ ...f, [k]: v }));

  const LABELS = { nom: 'Nom commercial', telephone: 'Téléphone', email: 'Email', devise: 'Devise', ninea: 'NINEA', rccm: 'RCCM', tva: 'TVA par défaut' } as const;
  const next = () => {
    clearFieldErrors();
    const err = step === 1
      ? companyError({ nom: initialNom, telephone: form.telephone, devise: form.devise }, 'NINEA', defaultCountry(entreprise.data?.pays))
      : step === 2 ? companyError({ ninea: form.ninea, rccm: form.rccm, tva: form.assujetti_tva ? form.tva : 0 }) : null;
    if (err) { fieldError(LABELS[err.field], err.msg); return; }
    if (step === STEPS.length - 1) finish(); else setStep(s => s + 1);
  };

  const finish = async (skip = false) => {
    setSaving(true);
    try {
      if (!skip) {
        await entreprise.upsert({
          nom: initialNom || 'Mon Entreprise',
          telephone: form.telephone || entreprise.data?.telephone || null,
          adresse: form.adresse || entreprise.data?.adresse || null,
          ninea: form.ninea || entreprise.data?.ninea || null,
          rccm: form.rccm || entreprise.data?.rccm || null,
          regime_fiscal: form.regime_fiscal,
          tva: form.assujetti_tva ? Number(form.tva) || 0 : 0,
          assujetti_tva: form.assujetti_tva,
          brs_active: form.brs_active,
          devise: form.devise,
          conditions_paiement_defaut: form.conditions_paiement_defaut || null,
          penalites_retard_defaut: form.penalites_retard_defaut || null,
          modules: [...modules],
          activite,
        });
      }
      await profile.update({ onboarding_completed: true });
      toast.success(skip ? 'Configuration passée' : 'Configuration terminée. Bienvenue !');
    } catch (e: unknown) {
      toast.error(errorMessage(e, 'Erreur lors de l\'enregistrement'));
    } finally {
      setSaving(false);
    }
  };

  const inputCls = 'w-full bg-background border-[1.5px] border-border rounded-lg py-2.5 px-3 text-sm text-foreground outline-none focus:border-primary';
  const labelCls = 'block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1';

  return (
    <Dialog open onOpenChange={() => { /* bloquant */ }}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto [&>button]:hidden">
        {/* Progress */}
        <div className="flex items-center gap-1.5 mb-1">
          {STEPS.map((s, i) => (
            <div key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-primary' : 'bg-muted'}`} />
          ))}
        </div>
        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
          Étape {step + 1}/{STEPS.length} · {STEPS[step]}
        </p>

        {step === 0 && (
          <div className="space-y-3 py-2 text-center">
            <div className="w-14 h-14 rounded-2xl gradient-primary flex items-center justify-center mx-auto shadow-primary">
              <Rocket className="w-7 h-7 text-primary-foreground" />
            </div>
            <h2 className="text-xl font-black text-foreground">Bienvenue {userName ? userName.split(' ')[0] : ''} !</h2>
            <p className="text-sm text-muted-foreground">
              Trois minutes pour configurer votre entreprise : vos factures et devis seront immédiatement conformes aux mentions DGI.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3 py-2">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground"><Building2 className="w-4 h-4 text-primary" /> Identité de l'entreprise</div>
            <div>
              <label className={labelCls}>Nom commercial *</label>
              <input className={inputCls} value={initialNom} onChange={e => set('nom', e.target.value)} placeholder="Ex: GROWHUB SARL" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-3">
              <div>
                <label className={labelCls}>Téléphone</label>
                <PhoneInput value={form.telephone} defaultIso={defaultCountry(entreprise.data?.pays)} onChange={v => set('telephone', v)} />
              </div>
              <div>
                <label className={labelCls}>Devise</label>
                <input className={inputCls} value={form.devise} onChange={e => set('devise', e.target.value)} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Adresse</label>
              <input className={inputCls} value={form.adresse} onChange={e => set('adresse', e.target.value)} placeholder="Dakar, Sénégal" />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 py-2">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground"><Receipt className="w-4 h-4 text-primary" /> Mentions fiscales (DGI)</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>NINEA</label>
                <input className={inputCls} value={form.ninea} onChange={e => set('ninea', e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>RCCM</label>
                <input className={inputCls} value={form.rccm} onChange={e => set('rccm', e.target.value)} />
              </div>
            </div>
            <FiscalChoices tva={form.assujetti_tva} brs={form.brs_active} taux={form.tva}
              onChange={v => setForm(f => ({ ...f, ...v }))} />
            <div>
              <label className={labelCls}>Régime fiscal</label>
              <select className={inputCls} value={form.regime_fiscal} onChange={e => set('regime_fiscal', e.target.value)}>
                {REGIMES_FISCAUX.filter(r => r !== 'Exonéré').map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Conditions de paiement</label>
              <input className={inputCls} value={form.conditions_paiement_defaut} onChange={e => set('conditions_paiement_defaut', e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Pénalités de retard</label>
              <input className={inputCls} value={form.penalites_retard_defaut} onChange={e => set('penalites_retard_defaut', e.target.value)} />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-black text-foreground">Que vendez-vous ?</h2>
              <p className="text-xs text-muted-foreground mt-1 mb-2">Le catalogue, les factures et les modules proposés s'adaptent à votre choix.</p>
              <ActiviteChoice value={activite} onChange={a => { setActivite(a); setModules(m => modulesPourActivite(a, m as Set<string>) as Set<ModuleId>); }} />
            </div>
            <div className="pt-1">
              <h2 className="text-base font-black text-foreground">Quels modules voulez-vous utiliser ?</h2>
              <p className="text-xs text-muted-foreground mt-1">Le menu n'affichera que les modules choisis. Vous pourrez en ajouter ou en retirer à tout moment dans « Entreprise & modules ».</p>
            </div>
            <div className="max-h-[50vh] overflow-y-auto pr-1">
              <ModulesPicker value={modules} onChange={setModules} />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 py-2 text-center">
            <div className="w-14 h-14 rounded-2xl bg-success/10 flex items-center justify-center mx-auto">
              <Check className="w-7 h-7 text-success" />
            </div>
            <h2 className="text-lg font-black text-foreground">Tout est prêt</h2>
            <p className="text-sm text-muted-foreground">
              Vous pouvez modifier ces informations et vos modules à tout moment dans « Entreprise & modules ».
            </p>
            <ul className="text-left text-sm space-y-1.5 bg-muted/40 rounded-xl p-3">
              <li>1. Ajoutez vos clients</li>
              <li>2. Créez votre première facture ou devis</li>
              <li>3. {modules.has('tresorerie') ? 'Suivez vos encaissements et vos soldes dans la Trésorerie' : modules.has('depenses') ? 'Notez vos dépenses dans le module Dépenses' : 'Encaissez vos factures : un reçu est émis à chaque paiement'}</li>
            </ul>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            onClick={() => (step === 0 ? finish(true) : setStep(s => s - 1))}
            disabled={saving}
            className="px-3 py-2 text-xs font-semibold rounded-lg border-[1.5px] border-border text-muted-foreground hover:bg-background disabled:opacity-50 flex items-center gap-1.5"
          >
            {step === 0 ? 'Passer' : <><ArrowLeft className="w-3.5 h-3.5" /> Retour</>}
          </button>
          <button
            onClick={next}
            disabled={saving || (step === 1 && !initialNom.trim())}
            className="px-4 py-2 text-xs font-bold rounded-lg gradient-primary text-primary-foreground disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving ? '…' : step === STEPS.length - 1 ? 'Commencer' : <>Continuer <ArrowRight className="w-3.5 h-3.5" /></>}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
