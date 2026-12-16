import { describe, it, expect } from 'vitest';
import { csvCell } from '@/utils/csvSafe';

describe('cellules CSV sans formules actives', () => {
  it.each(['=HYPERLINK("http://x","y")', '+33123', '-1+1', '@SUM(A1)', '  =1+1', '\t=1'])(
    'neutralise %s', (v) => {
      expect(csvCell(v).startsWith(`"'`)).toBe(true);
    });
  it('laisse le texte normal et les nombres intacts', () => {
    expect(csvCell('Awa Diop')).toBe('"Awa Diop"');
    expect(csvCell(-5000)).toBe('"-5000"');
    expect(csvCell(null)).toBe('""');
  });
  it('double les guillemets', () => {
    expect(csvCell('a"b')).toBe('"a""b"');
  });
});
