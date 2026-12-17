-- Offre de lancement prolongée : toutes les fonctionnalités Pro gratuites jusqu'au 31/03/2027 inclus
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
