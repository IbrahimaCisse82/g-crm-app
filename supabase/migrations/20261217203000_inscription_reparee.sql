-- Inscription impossible (erreur 500 « Database error saving new user »), constatée le 17/12/2026.
-- Cause : à la création d'un compte, handle_new_user insère 10 catégories par défaut.
-- La limite du plan Gratuit (5 catégories) interroge get_user_plan ; depuis le 17/12 celle-ci
-- répondait « free » quand aucun utilisateur n'est connecté (cas de l'inscription),
-- donc la 6e catégorie était refusée et toute l'inscription annulée.

-- 1. get_user_plan : un utilisateur connecté ne lit que son propre plan (ou un admin) ;
--    les appels internes (déclencheurs, sans session) lisent le vrai plan.
--    L'exécution n'est plus ouverte aux visiteurs non connectés.
CREATE OR REPLACE FUNCTION public.get_user_plan(_user uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.uid() <> _user AND NOT public.has_role(auth.uid(), 'admin') THEN
    RETURN 'free';
  END IF;
  RETURN CASE
    WHEN now() <= timestamptz '2027-03-31 23:59:59+00' THEN 'pro'
    WHEN EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.user_id = _user AND s.plan = 'pro' AND s.status = 'active'
        AND (s.expires_at IS NULL OR s.expires_at > now())
    ) THEN 'pro'
    ELSE 'free'
  END;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_user_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_plan(uuid) TO authenticated, service_role;

-- 2. Les limites du plan Gratuit s'appliquent aux saisies de l'utilisateur,
--    pas aux données créées par le système (catégories par défaut à l'inscription).
CREATE OR REPLACE FUNCTION public.enforce_free_limit_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _plan text;
  _count int;
  _limit int := TG_ARGV[1]::int;
  _table text := TG_ARGV[0];
  _label text := TG_ARGV[2];
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  _plan := COALESCE(public.get_user_plan(NEW.user_id), 'free');
  IF _plan = 'pro' THEN RETURN NEW; END IF;

  EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', _table)
    INTO _count USING NEW.user_id;

  IF _count >= _limit THEN
    RAISE EXCEPTION 'Limite du plan Gratuit atteinte : % maximum %. Passez à Pro pour continuer.', _limit, _label
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
