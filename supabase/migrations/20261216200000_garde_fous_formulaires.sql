-- Garde-fous côté base (en plus des contrôles des formulaires)
-- 1. Un avoir ne peut pas dépasser le TTC de la facture, avoirs précédents compris
CREATE OR REPLACE FUNCTION public.validate_avoir_facture()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _owner uuid; _ttc numeric; _deja numeric;
BEGIN
  IF NEW.facture_id IS NULL THEN
    RAISE EXCEPTION 'Un avoir doit être rattaché à une facture source.' USING ERRCODE = 'P0001';
  END IF;
  SELECT user_id, montant_ttc INTO _owner, _ttc FROM public.factures WHERE id = NEW.facture_id FOR UPDATE;
  IF _owner IS NULL THEN
    RAISE EXCEPTION 'Facture source introuvable.' USING ERRCODE = 'P0001';
  END IF;
  IF _owner <> NEW.user_id THEN
    RAISE EXCEPTION 'La facture source ne vous appartient pas.' USING ERRCODE = 'P0001';
  END IF;
  IF COALESCE(NEW.montant_ttc, 0) <= 0 THEN
    RAISE EXCEPTION 'Le montant de l''avoir doit être supérieur à 0.' USING ERRCODE = 'P0001';
  END IF;
  SELECT COALESCE(SUM(montant_ttc), 0) INTO _deja FROM public.avoirs WHERE facture_id = NEW.facture_id;
  IF _deja + NEW.montant_ttc > _ttc + 0.5 THEN
    RAISE EXCEPTION 'L''avoir dépasse le montant encore créditable sur la facture (% FCFA).', GREATEST(0, round(_ttc - _deja))
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

-- 2. Pas de prix négatif dans le catalogue
ALTER TABLE public.produits DROP CONSTRAINT IF EXISTS produits_prix_positif;
ALTER TABLE public.produits ADD CONSTRAINT produits_prix_positif CHECK (prix >= 0) NOT VALID;

-- 3. Pas de solde initial négatif sur un compte de trésorerie
ALTER TABLE public.comptes_tresorerie DROP CONSTRAINT IF EXISTS comptes_solde_initial_positif;
ALTER TABLE public.comptes_tresorerie ADD CONSTRAINT comptes_solde_initial_positif CHECK (COALESCE(solde, 0) >= 0) NOT VALID;
