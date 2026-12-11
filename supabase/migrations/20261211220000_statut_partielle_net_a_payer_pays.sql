-- Correctifs issus du test E2E du 11/12/2026
-- 1. Le statut « Partielle » (paiement ou avoir partiel) était refusé par la contrainte d'origine.
ALTER TABLE public.factures DROP CONSTRAINT IF EXISTS factures_statut_check;
ALTER TABLE public.factures
  ADD CONSTRAINT factures_statut_check
  CHECK (statut IN ('Payée', 'Partielle', 'En attente', 'En retard', 'Annulée'));

-- 2. Pays de l'entreprise : pilote les mentions légales et le libellé de l'identifiant fiscal (NINEA, IFU…).
ALTER TABLE public.entreprises ADD COLUMN IF NOT EXISTS pays text NOT NULL DEFAULT 'SN';
ALTER TABLE public.entreprises DROP CONSTRAINT IF EXISTS entreprises_pays_check;
ALTER TABLE public.entreprises
  ADD CONSTRAINT entreprises_pays_check CHECK (pays IN ('SN', 'BF', 'CI', 'ML', 'BJ', 'TG', 'NE', 'GN', 'AUTRE'));
-- Entreprises existantes dont l'adresse mentionne le Burkina Faso
UPDATE public.entreprises SET pays = 'BF'
 WHERE pays = 'SN' AND adresse ILIKE '%burkina%';

-- 3. Avec une retenue à la source, le client ne règle que le net à payer (TTC − retenue) :
--    une facture est soldée quand le réglé atteint ce montant.
CREATE OR REPLACE FUNCTION public.apply_avoir_to_facture()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _du numeric; _regle numeric; _new_regle numeric;
BEGIN
  SELECT COALESCE(net_a_payer, montant_ttc - COALESCE(montant_retenue, 0)), COALESCE(montant_regle, 0)
    INTO _du, _regle
    FROM public.factures WHERE id = NEW.facture_id;
  _new_regle := LEAST(_du, _regle + NEW.montant_ttc);

  UPDATE public.factures
     SET montant_regle = _new_regle,
         statut = CASE
           WHEN _new_regle >= _du THEN 'Payée'
           WHEN _new_regle > 0 THEN 'Partielle'
           ELSE statut
         END
   WHERE id = NEW.facture_id;
  RETURN NEW;
END;
$$;
