import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  single: vi.fn(),
  updateSelect: vi.fn(),
  updateArgs: [] as unknown[],
  eqArgs: [] as unknown[][],
  insert: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/integrations/supabase/client', () => {
  const updateChain = {
    eq: (...a: unknown[]) => { m.eqArgs.push(a); return updateChain; },
    select: () => m.updateSelect(),
  };
  return {
    supabase: {
      rpc: (...a: unknown[]) => m.rpc(...a),
      from: (table: string) => ({
        select: () => ({ eq: () => ({ single: () => m.single() }) }),
        update: (v: unknown) => { m.updateArgs.push(v); return updateChain; },
        insert: (v: unknown) => Object.assign(Promise.resolve(m.insert(table, v)), {
          select: () => ({ single: () => Promise.resolve({ data: { numero: 'REC-2026-00009' }, error: null }) }),
        }),
      }),
    },
  };
});

import { usePayment } from '@/hooks/usePayment';

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: new QueryClient() }, children);

const facture = { id: 'f1', numero: 'FAC-2026-00002', montant_ttc: 690000, montant_retenue: 30000, net_a_payer: 660000, montant_regle: 0, user_id: 'u1' };
const missingFn = { code: 'PGRST202', message: 'Could not find the function public.record_payment' };

beforeEach(() => {
  Object.values(m).forEach(v => typeof v === 'function' && (v as ReturnType<typeof vi.fn>).mockReset());
  m.updateArgs = []; m.eqArgs = [];
  m.insert.mockResolvedValue({ error: null });
});

describe('usePayment — fonction record_payment (base)', () => {
  it('délègue le calcul à la base et renvoie son résultat', async () => {
    m.rpc.mockResolvedValue({ data: { numero: 'FAC-2026-00002', montant_regle: 300000, is_fully_paid: false }, error: null });
    const { result } = renderHook(() => usePayment(), { wrapper });
    const r = await result.current.submitPayment({ factureId: 'f1', amount: 300000, mode_paiement: 'Wave', date_operation: '2026-12-12' });
    expect(m.rpc).toHaveBeenCalledWith('record_payment', { _facture_id: 'f1', _amount: 300000, _mode: 'Wave', _date: '2026-12-12' });
    expect(r).toEqual({ isFullyPaid: false, newRegle: 300000, numero: 'FAC-2026-00002', recuNumero: 'REC-2026-00009' });
    expect(m.insert).toHaveBeenCalledWith('recus', expect.objectContaining({ facture_id: 'f1', montant: 300000, mode_paiement: 'Wave' }));
    expect(m.updateArgs).toHaveLength(0); // aucune écriture côté client
  });

  it('remonte le refus de la base (trop-perçu) sans écrire', async () => {
    m.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Le montant ne peut pas dépasser le reste dû (260000 FCFA)' } });
    const { result } = renderHook(() => usePayment(), { wrapper });
    await expect(result.current.submitPayment({ factureId: 'f1', amount: 290000, mode_paiement: 'Espèce' })).rejects.toMatchObject({ code: 'P0001' });
    expect(m.updateArgs).toHaveLength(0);
    expect(m.insert).not.toHaveBeenCalled();
  });
});

describe('usePayment — repli si la migration n\'est pas appliquée', () => {
  it('relit la facture en base et calcule sur le net à payer', async () => {
    m.rpc.mockResolvedValue({ data: null, error: missingFn });
    m.single.mockResolvedValue({ data: { ...facture, montant_regle: 400000 }, error: null }); // avoir déjà appliqué en base
    m.updateSelect.mockResolvedValue({ data: [{ id: 'f1' }], error: null });
    const { result } = renderHook(() => usePayment(), { wrapper });
    const r = await result.current.submitPayment({ factureId: 'f1', amount: 260000, mode_paiement: 'Espèce' });
    expect(r).toEqual({ isFullyPaid: true, newRegle: 660000, numero: 'FAC-2026-00002', recuNumero: 'REC-2026-00009' });
    expect(m.updateArgs[0]).toEqual({ montant_regle: 660000, statut: 'Payée', mode_paiement: 'Espèce' });
    expect(m.eqArgs).toContainEqual(['montant_regle', 400000]); // verrou optimiste
    expect(m.insert).toHaveBeenCalledWith('journal', expect.objectContaining({ montant: 260000, type: 'Recette', libelle: 'Paiement total facture FAC-2026-00002' }));
  });

  it('refuse si la facture a changé entre la lecture et l\'écriture', async () => {
    m.rpc.mockResolvedValue({ data: null, error: missingFn });
    m.single.mockResolvedValue({ data: facture, error: null });
    m.updateSelect.mockResolvedValue({ data: [], error: null }); // aucune ligne : réglé modifié entre-temps
    const { result } = renderHook(() => usePayment(), { wrapper });
    await expect(result.current.submitPayment({ factureId: 'f1', amount: 100000, mode_paiement: 'Espèce' })).rejects.toThrow(/modifiée entre-temps/);
    expect(m.insert).not.toHaveBeenCalled();
  });

  it('refuse un montant supérieur au net restant', async () => {
    m.rpc.mockResolvedValue({ data: null, error: missingFn });
    m.single.mockResolvedValue({ data: facture, error: null });
    const { result } = renderHook(() => usePayment(), { wrapper });
    await expect(result.current.submitPayment({ factureId: 'f1', amount: 690000, mode_paiement: 'Espèce' })).rejects.toThrow(/reste dû/);
    expect(m.updateArgs).toHaveLength(0);
  });
});
