-- 1. Le plan d'abonnement d'un compte n'est visible que par ce compte (ou un administrateur).
--    Avant : n'importe quel visiteur pouvait interroger le plan de n'importe quel identifiant.
CREATE OR REPLACE FUNCTION public.get_user_plan(_user uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR (auth.uid() <> _user AND NOT public.has_role(auth.uid(), 'admin')) THEN
    RETURN 'free';
  END IF;
  RETURN CASE
    -- Offre de lancement : toutes les fonctionnalités Pro gratuites jusqu'au 31/12/2026
    WHEN now() <= timestamptz '2026-12-31 23:59:59+00' THEN 'pro'
    WHEN EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.user_id = _user AND s.plan = 'pro' AND s.status = 'active'
        AND (s.expires_at IS NULL OR s.expires_at > now())
    ) THEN 'pro'
    ELSE 'free'
  END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_user_plan(uuid) FROM anon;

-- 2. Numérotation : l'année du numéro est celle de la pièce, pas celle du jour de saisie.
--    Avant : une facture datée du 31/12/2026 saisie le 01/01/2027 recevait FAC-2027-00001.
-- l'ancienne version à 2 arguments est remplacée (sinon les appels seraient ambigus)
DROP FUNCTION IF EXISTS public.next_doc_numero(text, text);
CREATE OR REPLACE FUNCTION public.next_doc_numero(_doc_type text, _prefix text, _year integer DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _user uuid := auth.uid(); _y integer := COALESCE(_year, EXTRACT(YEAR FROM CURRENT_DATE)::int); _next integer;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO public.document_counters (user_id, doc_type, year, last_value)
  VALUES (_user, _doc_type, _y, 1)
  ON CONFLICT (user_id, doc_type, year)
  DO UPDATE SET last_value = public.document_counters.last_value + 1
  RETURNING last_value INTO _next;
  RETURN _prefix || '-' || _y || '-' || lpad(_next::text, 5, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_doc_numero()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _d date;
BEGIN
  IF NEW.numero IS NULL OR btrim(NEW.numero) = '' THEN
    -- 3e argument du déclencheur : nom de la colonne de date de la pièce
    IF TG_NARGS >= 3 THEN _d := (to_jsonb(NEW) ->> TG_ARGV[2])::date; END IF;
    NEW.numero := public.next_doc_numero(TG_ARGV[0], TG_ARGV[1], EXTRACT(YEAR FROM COALESCE(_d, CURRENT_DATE))::int);
  END IF;
  RETURN NEW;
END;
$$;

-- Déclencheurs : on transmet la colonne de date de chaque pièce
DROP TRIGGER IF EXISTS trg_assign_numero ON public.factures;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.factures
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('facture', 'FAC', 'date_facture');
DROP TRIGGER IF EXISTS trg_assign_numero ON public.devis;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.devis
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('devis', 'DEV', 'date_devis');
DROP TRIGGER IF EXISTS trg_assign_numero ON public.avoirs;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.avoirs
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('avoir', 'AVO', 'date_avoir');
DROP TRIGGER IF EXISTS trg_assign_numero ON public.recus;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.recus
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('recu', 'REC', 'date_recu');
