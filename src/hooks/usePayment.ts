import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { computePayment } from '@/lib/invoiceCalc';
import { montantDu } from '@/lib/fiscal';

interface PaymentParams {
  factureId: string;
  amount: number;
  mode_paiement: string;
  date_operation?: string;
}

export interface PaymentResult {
  isFullyPaid: boolean;
  newRegle: number;
  numero: string;
}

/** La fonction SQL n'existe pas encore (migration non appliquée) */
const isMissingFunction = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST202' || e.code === '42883' || /record_payment/.test(e.message || '') && /not find|does not exist/i.test(e.message || ''));

/**
 * Encaissement d'une facture.
 * Le calcul se fait dans la base (fonction `record_payment`) sur les montants à jour :
 * un avoir ou un autre paiement enregistré entre-temps n'est jamais écrasé.
 */
export function usePayment() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['factures', user?.id] });
    qc.invalidateQueries({ queryKey: ['journal', user?.id] });
  };

  const submitPayment = async ({ factureId, amount, mode_paiement, date_operation }: PaymentParams): Promise<PaymentResult> => {
    if (!Number.isInteger(amount) || amount < 1) throw new Error('Montant invalide : saisissez un nombre entier de FCFA (au moins 1)');
    const date = date_operation || new Date().toISOString().slice(0, 10);

    const { data, error } = await supabase.rpc('record_payment', {
      _facture_id: factureId, _amount: amount, _mode: mode_paiement, _date: date,
    });
    if (!error) {
      refresh();
      const r = data as { numero: string; montant_regle: number; is_fully_paid: boolean };
      return { isFullyPaid: r.is_fully_paid, newRegle: Number(r.montant_regle), numero: r.numero };
    }
    if (!isMissingFunction(error)) {
      refresh(); // la facture a pu changer : on recharge avant que l'utilisateur réessaie
      throw error;
    }

    // Repli (migration pas encore appliquée) : relecture fraîche + mise à jour conditionnelle
    const { data: inv, error: readErr } = await supabase
      .from('factures')
      .select('id, numero, montant_ttc, montant_retenue, net_a_payer, montant_regle, user_id')
      .eq('id', factureId)
      .single();
    if (readErr || !inv) throw readErr || new Error('Facture introuvable');

    const current = inv.montant_regle || 0;
    const { newRegle, isFullyPaid, statut } = computePayment(montantDu(inv), current, amount);

    const { data: updated, error: updErr } = await supabase
      .from('factures')
      .update({ montant_regle: newRegle, statut, mode_paiement })
      .eq('id', inv.id)
      .eq('montant_regle', current) // échoue si un avoir/paiement a modifié la facture entre-temps
      .select('id');
    if (updErr) throw updErr;
    if (!updated?.length) {
      refresh();
      throw new Error('La facture a été modifiée entre-temps. Vérifiez le reste dû puis réessayez.');
    }

    const { error: jErr } = await supabase.from('journal').insert({
      user_id: inv.user_id,
      libelle: `Paiement ${isFullyPaid ? 'total' : 'partiel'} facture ${inv.numero}`,
      type: 'Recette',
      montant: amount,
      mode_paiement,
      categorie: 'Vente',
      date_operation: date,
      facture_id: inv.id,
    });
    refresh();
    if (jErr) throw jErr;

    return { isFullyPaid, newRegle, numero: inv.numero };
  };

  return { submitPayment };
}
