/**
 * Format a date string (YYYY-MM-DD or ISO) to French locale format
 */
export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    const date = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
    // Espaces insécables : une date ne se coupe jamais sur deux lignes
    return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ /g, '\u00A0');
  } catch {
    return dateStr;
  }
}
