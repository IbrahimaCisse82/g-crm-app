/**
 * Neutralise les formules de tableur (Excel, LibreOffice, Sheets) dans une cellule CSV :
 * une valeur texte commençant par = + - @ (ou tabulation / retour chariot) est préfixée
 * d'une apostrophe pour être lue comme du texte. Les nombres ne sont pas modifiés.
 */
export function csvCell(value: unknown): string {
  if (typeof value === 'number') return `"${value}"`;
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
