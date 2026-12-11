/**
 * Message lisible pour une erreur Supabase / PostgREST / JS.
 * Les erreurs PostgREST ne sont pas des instances de Error : `e instanceof Error` les perdait
 * et l'utilisateur ne voyait que « Erreur ».
 */
const CODES: Record<string, string> = {
  '23514': "Opération refusée par la base de données : une valeur n'est pas autorisée.",
  '23505': 'Cet enregistrement existe déjà (doublon).',
  '23503': 'Cet élément est lié à un autre enregistrement.',
  '42501': "Vous n'avez pas les droits pour effectuer cette opération.",
  'PGRST301': 'Votre session a expiré. Reconnectez-vous.',
};

export function errorMessage(e: unknown, fallback = 'Une erreur est survenue'): string {
  if (!e) return fallback;
  if (typeof e === 'string') return e;
  const o = e as { message?: unknown; code?: unknown; details?: unknown };
  const code = typeof o.code === 'string' ? o.code : '';
  const msg = typeof o.message === 'string' ? o.message.trim() : '';
  // Exceptions métier levées par nos triggers (RAISE EXCEPTION … ERRCODE P0001) : message déjà en français
  if (code === 'P0001' && msg) return msg;
  if (code && CODES[code]) return CODES[code];
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'Connexion impossible. Vérifiez votre accès Internet.';
  return msg || fallback;
}
