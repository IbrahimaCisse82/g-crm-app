import { describe, it, expect, vi, afterEach } from 'vitest';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: toastError, loading: vi.fn(), success: vi.fn() } }));
// html2canvas ne répond jamais : simule un rendu navigateur bloqué
vi.mock('html2canvas', () => ({ default: () => new Promise(() => {}) }));
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ data: 'pro', error: null })) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) }, rpc },
}));

import { withTimeout, PdfTimeoutError, downloadPdf, pdfFileName, CLIENT_PDF_TIMEOUT_MS } from '@/utils/generatePdf';

const data = {
  type: 'facture' as const, numero: 'FAC/2026/001', date: '2026-12-11', client: 'Client',
  articles: [{ nom: 'A', quantite: 1, prix_unitaire: 1000 }], montant_ht: 1000, montant_tva: 180, montant_ttc: 1180, tva_pct: 18,
};

afterEach(() => { vi.useRealTimers(); toastError.mockClear(); });

describe('fallback PDF serveur', () => {
  it('le délai navigateur est de 8 s', () => {
    expect(CLIENT_PDF_TIMEOUT_MS).toBe(8000);
  });

  it('withTimeout rejette avec PdfTimeoutError', async () => {
    vi.useFakeTimers();
    const p = withTimeout(new Promise(() => {}), 8000);
    vi.advanceTimersByTime(8001);
    await expect(p).rejects.toBeInstanceOf(PdfTimeoutError);
  });

  it('withTimeout laisse passer un rendu rapide', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 8000)).resolves.toBe('ok');
  });

  it('au-delà de 8 s, propose « Générer côté serveur »', async () => {
    vi.useFakeTimers();
    const p = downloadPdf(data);
    await vi.advanceTimersByTimeAsync(8001);
    await expect(p).resolves.toBe('fallback');
    expect(toastError).toHaveBeenCalledWith(
      'La génération du PDF prend trop de temps',
      expect.objectContaining({ action: expect.objectContaining({ label: 'Générer côté serveur' }) }),
    );
    expect(document.querySelectorAll('iframe')).toHaveLength(0); // iframe nettoyée
  });

  it('refuse le PDF quand le serveur indique le plan Gratuit', async () => {
    rpc.mockResolvedValueOnce({ data: 'free', error: null });
    await expect(downloadPdf(data)).resolves.toBe('fallback');
    expect(toastError).toHaveBeenCalledWith('Export PDF réservé au plan Pro');
    expect(document.querySelectorAll('iframe')).toHaveLength(0);
  });

  it('nom de fichier sans séparateurs de chemin', () => {
    expect(pdfFileName(data)).toBe('Facture_FAC-2026-001.pdf');
  });
});
