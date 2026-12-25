import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import type { Fournisseur, FactureAchat, MouvementStock, Relance } from '@/types/modules';

// Tables des nouveaux modules : accès générique (les types générés de la base ne les connaissent pas encore).
const db = (t: string) => supabase.from(t as never) as unknown as ReturnType<typeof supabase.from>;

function useOwnTable<T>(table: string, order: string, ascending = false) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = [table, user?.id];
  const query = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await db(table).select('*').order(order, { ascending }).limit(1000);
      if (error) throw error;
      return (data ?? []) as unknown as T[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: [table] });
  const add = async (row: Record<string, unknown>) => {
    const { error } = await db(table).insert({ ...row, user_id: user!.id } as never);
    if (error) throw error;
    refresh();
  };
  const update = async (id: string, row: Record<string, unknown>) => {
    const { error } = await db(table).update(row as never).eq('id', id);
    if (error) throw error;
    refresh();
  };
  const archive = async (id: string) => {
    const { error } = await supabase.rpc('archive_record' as never, { _table: table, _id: id } as never);
    if (error) throw error;
    refresh();
  };
  return { data: query.data ?? [], isLoading: query.isLoading, add, update, archive, refresh };
}

export const useFournisseurs = () => useOwnTable<Fournisseur>('fournisseurs', 'nom', true);

export function useFacturesAchat() {
  const t = useOwnTable<FactureAchat>('factures_achat', 'date_facture');
  const qc = useQueryClient();
  // Une facture d'achat fait entrer du stock : on rafraîchit produits et mouvements
  const stock = () => { qc.invalidateQueries({ queryKey: ['produits'] }); qc.invalidateQueries({ queryKey: ['mouvements_stock'] }); };
  const add = async (row: Record<string, unknown>) => { await t.add(row); stock(); };
  const update = async (id: string, row: Record<string, unknown>) => { await t.update(id, row); stock(); };
  const archive = async (id: string) => { await t.archive(id); stock(); };
  const pay = async (id: string, amount: number, mode: string, date: string, compte?: string) => {
    const { error } = await supabase.rpc('record_purchase_payment' as never, { _facture_achat_id: id, _amount: amount, _mode: mode, _date: date, ...(compte ? { _compte: compte } : {}) } as never);
    if (error) throw error;
    t.refresh();
    qc.invalidateQueries({ queryKey: ['journal'] });
  };
  return { ...t, add, update, archive, pay };
}

export function useMouvementsStock() {
  const t = useOwnTable<MouvementStock>('mouvements_stock', 'created_at');
  const qc = useQueryClient();
  const add = async (row: Record<string, unknown>) => {
    await t.add(row);
    qc.invalidateQueries({ queryKey: ['produits'] });
  };
  return { ...t, add };
}

export const useRelances = () => useOwnTable<Relance>('relances', 'created_at');
