-- Options fiscales de l'entreprise : facturation avec/sans TVA, avec/sans retenue BRS.
-- Valeur par défaut « oui » : les comptes existants ne changent pas.
ALTER TABLE public.entreprises
  ADD COLUMN IF NOT EXISTS assujetti_tva boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS brs_active boolean NOT NULL DEFAULT true;
-- Cohérence avec l'ancien réglage « Exonéré de TVA »
UPDATE public.entreprises SET assujetti_tva = false WHERE regime_fiscal = 'Exonéré' AND assujetti_tva;
