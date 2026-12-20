-- Régime TVA figé sur chaque document (facture, devis, avoir) au moment de sa création.
-- Un changement ultérieur du réglage de l'entreprise ne modifie plus l'affichage des documents déjà émis.

ALTER TABLE public.factures ADD COLUMN IF NOT EXISTS avec_tva boolean;
ALTER TABLE public.devis    ADD COLUMN IF NOT EXISTS avec_tva boolean;
ALTER TABLE public.avoirs   ADD COLUMN IF NOT EXISTS avec_tva boolean;

-- Documents existants : « avec TVA » s'ils en contiennent, sinon le réglage actuel de l'entreprise
UPDATE public.factures d SET avec_tva = COALESCE(d.montant_tva, 0) > 0
  OR COALESCE((SELECT e.assujetti_tva AND e.regime_fiscal IS DISTINCT FROM 'Exonéré' FROM public.entreprises e WHERE e.user_id = d.user_id), true)
  WHERE d.avec_tva IS NULL;
UPDATE public.devis d SET avec_tva = COALESCE(d.montant_tva, 0) > 0
  OR COALESCE((SELECT e.assujetti_tva AND e.regime_fiscal IS DISTINCT FROM 'Exonéré' FROM public.entreprises e WHERE e.user_id = d.user_id), true)
  WHERE d.avec_tva IS NULL;
-- Avoir : même régime que sa facture d'origine.
-- Les avoirs sont immuables : la protection est suspendue le temps de renseigner ce seul champ
-- (dans la même transaction), puis rétablie.
ALTER TABLE public.avoirs DISABLE TRIGGER trg_avoirs_immutable_upd;
UPDATE public.avoirs a SET avec_tva = COALESCE(a.montant_tva, 0) > 0
  OR COALESCE((SELECT f.avec_tva FROM public.factures f WHERE f.id = a.facture_id),
              (SELECT e.assujetti_tva AND e.regime_fiscal IS DISTINCT FROM 'Exonéré' FROM public.entreprises e WHERE e.user_id = a.user_id), true)
  WHERE a.avec_tva IS NULL;
ALTER TABLE public.avoirs ENABLE TRIGGER trg_avoirs_immutable_upd;

-- Nouveaux documents : régime fixé à la création, quel que soit le chemin d'enregistrement
CREATE OR REPLACE FUNCTION public.set_doc_avec_tva()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.avec_tva IS NULL THEN
    IF COALESCE(NEW.montant_tva, 0) > 0 THEN
      NEW.avec_tva := true;
    ELSIF TG_TABLE_NAME = 'avoirs' AND NEW.facture_id IS NOT NULL THEN
      SELECT f.avec_tva INTO NEW.avec_tva FROM public.factures f WHERE f.id = NEW.facture_id;
    END IF;
    IF NEW.avec_tva IS NULL THEN
      SELECT e.assujetti_tva AND e.regime_fiscal IS DISTINCT FROM 'Exonéré' INTO NEW.avec_tva
        FROM public.entreprises e WHERE e.user_id = NEW.user_id;
    END IF;
    NEW.avec_tva := COALESCE(NEW.avec_tva, true);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_doc_avec_tva() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_factures_avec_tva ON public.factures;
CREATE TRIGGER trg_factures_avec_tva BEFORE INSERT ON public.factures FOR EACH ROW EXECUTE FUNCTION public.set_doc_avec_tva();
DROP TRIGGER IF EXISTS trg_devis_avec_tva ON public.devis;
CREATE TRIGGER trg_devis_avec_tva BEFORE INSERT ON public.devis FOR EACH ROW EXECUTE FUNCTION public.set_doc_avec_tva();
DROP TRIGGER IF EXISTS trg_avoirs_avec_tva ON public.avoirs;
CREATE TRIGGER trg_avoirs_avec_tva BEFORE INSERT ON public.avoirs FOR EACH ROW EXECUTE FUNCTION public.set_doc_avec_tva();

