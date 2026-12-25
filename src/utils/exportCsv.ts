import { csvCell } from './csvSafe';
import { enregistrerFichier } from '@/lib/native';

/**
 * Export data to CSV and trigger download
 */
export function exportCsv(filename: string, headers: string[], rows: string[][]) {
  const BOM = '\uFEFF'; // UTF-8 BOM for Excel compatibility
  const csvContent = [
    headers.join(';'),
    ...rows.map(row => row.map(csvCell).join(';'))
  ].join('\n');

  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  void enregistrerFichier(blob, `${filename}.csv`);
}
