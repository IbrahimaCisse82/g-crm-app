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
  IF NEW.date_avoir IS NOT NULL AND NEW.date_avoir < (SELECT date_facture FROM public.factures WHERE id = NEW.facture_id) THEN
    RAISE EXCEPTION 'Un avoir ne peut pas être antérieur à sa facture.' USING ERRCODE = 'P0001';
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

-- 4. Journal : pas d'écriture à 0 ni de montant fractionnaire (FCFA entiers)
ALTER TABLE public.journal DROP CONSTRAINT IF EXISTS journal_montant_entier_positif;
ALTER TABLE public.journal ADD CONSTRAINT journal_montant_entier_positif
  CHECK (montant >= 1 AND montant = round(montant)) NOT VALID;

-- 5. Factures : chronologie (ni future, ni antérieure à la dernière facture) et total > 0
CREATE OR REPLACE FUNCTION public.validate_facture_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _derniere date;
BEGIN
  IF COALESCE(NEW.montant_ttc, 0) <= 0 THEN
    RAISE EXCEPTION 'Le montant de la facture doit être supérieur à 0.' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.date_facture > (now() AT TIME ZONE 'UTC')::date + 1 THEN
    RAISE EXCEPTION 'La date de facture ne peut pas être dans le futur.' USING ERRCODE = 'P0001';
  END IF;
  SELECT max(date_facture) INTO _derniere FROM public.factures
   WHERE user_id = NEW.user_id AND date_facture <= (now() AT TIME ZONE 'UTC')::date + 1;
  IF _derniere IS NOT NULL AND NEW.date_facture < _derniere THEN
    RAISE EXCEPTION 'La date de facture ne peut pas être antérieure à la dernière facture émise (%).', to_char(_derniere, 'DD/MM/YYYY')
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_facture_insert ON public.factures;
CREATE TRIGGER trg_validate_facture_insert
  BEFORE INSERT ON public.factures
  FOR EACH ROW EXECUTE FUNCTION public.validate_facture_insert();

-- 6. Une facture qui a reçu un paiement ou un avoir ne change plus de contenu : on la corrige par un avoir
CREATE OR REPLACE FUNCTION public.lock_facture_after_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (COALESCE(OLD.montant_regle, 0) > 0 OR EXISTS (SELECT 1 FROM public.avoirs WHERE facture_id = OLD.id))
     AND (NEW.montant_ttc IS DISTINCT FROM OLD.montant_ttc
          OR NEW.articles IS DISTINCT FROM OLD.articles
          OR NEW.client_id IS DISTINCT FROM OLD.client_id
          OR NEW.date_facture IS DISTINCT FROM OLD.date_facture) THEN
    RAISE EXCEPTION 'Cette facture a déjà reçu un paiement ou un avoir : corrigez-la par un avoir.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_lock_facture_after_payment ON public.factures;
CREATE TRIGGER trg_lock_facture_after_payment
  BEFORE UPDATE ON public.factures
  FOR EACH ROW EXECUTE FUNCTION public.lock_facture_after_payment();
