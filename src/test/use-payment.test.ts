import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const update = vi.fn().mockResolvedValue(undefined);
const add = vi.fn().mockResolvedValue(undefined);
const facture = { id: 'f1', numero: 'FAC-2026-001', montant_ttc: 118_000, montant_regle: 0 };
let data = [facture];

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/context/AppContext', () => ({
  useApp: () => ({ factures: { data, update }, journal: { add } }),
}));

import { usePayment } from '@/hooks/usePayment';

beforeEach(() => {
  update.mockClear();
  add.mockClear();
  data = [{ ...facture }];
});

describe('usePayment', () => {
  it('encaissement partiel : facture « Partielle » + recette au journal', async () => {
    const { result } = renderHook(() => usePayment());
    const r = await result.current.submitPayment({ factureId: 'f1', amount: 50_000, mode_paiement: 'Wave', date_operation: '2026-12-01' });

    expect(r).toEqual({ isFullyPaid: false, newRegle: 50_000, numero: 'FAC-2026-001' });
    expect(update).toHaveBeenCalledWith('f1', { montant_regle: 50_000, statut: 'Partielle', mode_paiement: 'Wave' });
    expect(add).toHaveBeenCalledWith(expect.objectContaining({
      type: 'Recette', montant: 50_000, facture_id: 'f1', date_operation: '2026-12-01',
      libelle: 'Paiement partiel facture FAC-2026-001',
    }));
  });

  it('encaissement total : facture « Payée »', async () => {
    data = [{ ...facture, montant_regle: 18_000 }];
    const { result } = renderHook(() => usePayment());
    const r = await result.current.submitPayment({ factureId: 'f1', amount: 100_000, mode_paiement: 'Espèce' });

    expect(r.isFullyPaid).toBe(true);
    expect(update).toHaveBeenCalledWith('f1', expect.objectContaining({ montant_regle: 118_000, statut: 'Payée' }));
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ libelle: 'Paiement total facture FAC-2026-001' }));
  });

  it('refuse un trop-perçu sans rien écrire', async () => {
    const { result } = renderHook(() => usePayment());
    await expect(result.current.submitPayment({ factureId: 'f1', amount: 200_000, mode_paiement: 'Espèce' })).rejects.toThrow(/reste dû/);
    expect(update).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it('refuse une facture inconnue', async () => {
    const { result } = renderHook(() => usePayment());
    await expect(result.current.submitPayment({ factureId: 'x', amount: 1, mode_paiement: 'Espèce' })).rejects.toThrow(/introuvable/);
  });
});
