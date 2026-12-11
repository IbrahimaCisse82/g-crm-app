import { useApp } from '@/context/AppContext';
import { computePayment } from '@/lib/invoiceCalc';
import { montantDu } from '@/lib/fiscal';

interface PaymentParams {
  factureId: string;
  amount: number;
  mode_paiement: string;
  date_operation?: string;
}

export function usePayment() {
  const { factures, journal } = useApp();

  const submitPayment = async ({ factureId, amount, mode_paiement, date_operation }: PaymentParams) => {
    const inv = factures.data.find(f => f.id === factureId);
    if (!inv) throw new Error('Facture introuvable');

    const { newRegle, isFullyPaid, statut } = computePayment(montantDu(inv), inv.montant_regle || 0, amount);

    // 1. Update invoice
    await factures.update(inv.id, {
      montant_regle: newRegle,
      statut,
      mode_paiement,
    });

    // 2. Create journal entry
    await journal.add({
      libelle: `Paiement ${isFullyPaid ? 'total' : 'partiel'} facture ${inv.numero}`,
      type: 'Recette',
      montant: amount,
      mode_paiement,
      categorie: 'Vente',
      date_operation: date_operation || new Date().toISOString().slice(0, 10),
      facture_id: inv.id,
    });

    return { isFullyPaid, newRegle, numero: inv.numero };
  };

  return { submitPayment };
}
