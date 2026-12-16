CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
      -- un utilisateur connecté ne peut interroger que son propre rôle ;
      -- sans session (appel serveur interne), la vérification reste possible
      AND (auth.uid() IS NULL OR auth.uid() = _user_id)
  )
$function$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.approve_subscription_request(_admin_id uuid, _request_id uuid, _admin_notes text DEFAULT NULL::text, _months integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _req public.subscription_requests%ROWTYPE;
  _existing public.subscriptions%ROWTYPE;
  _months_num int;
  _now timestamptz := now();
  _new_expiry timestamptz;
BEGIN
  -- L'identité fournie n'est jamais acceptée à la place de la session de l'appelant
  IF auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM _admin_id THEN
    RAISE EXCEPTION 'Access denied: admin role required' USING ERRCODE = 'P0001';
  END IF;
  IF _admin_id IS NULL OR NOT public.has_role(_admin_id, 'admin') THEN
    RAISE EXCEPTION 'Access denied: admin role required' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO _req FROM public.subscription_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Demande introuvable' USING ERRCODE = 'P0002';
  END IF;
  IF _req.status <> 'pending' THEN
    RAISE EXCEPTION 'Demande déjà traitée (statut: %)', _req.status USING ERRCODE = 'P0003';
  END IF;

  _months_num := GREATEST(1, LEAST(24, COALESCE(_months, 1)));

  SELECT * INTO _existing FROM public.subscriptions WHERE user_id = _req.user_id;

  _new_expiry := _now + (_months_num * INTERVAL '30 days');
  IF _existing.id IS NOT NULL AND _existing.plan = 'pro' AND _existing.expires_at IS NOT NULL AND _existing.expires_at > _now THEN
    _new_expiry := _existing.expires_at + (_months_num * INTERVAL '30 days');
  END IF;

  UPDATE public.subscription_requests
     SET status = 'approved', admin_notes = _admin_notes
   WHERE id = _request_id;

  IF _existing.id IS NOT NULL THEN
    UPDATE public.subscriptions
       SET plan = 'pro', status = 'active', starts_at = _now, expires_at = _new_expiry,
           payment_reference = _req.payment_reference, payment_mode = _req.payment_mode, amount = _req.amount
     WHERE user_id = _req.user_id;
  ELSE
    INSERT INTO public.subscriptions (user_id, plan, status, starts_at, expires_at, payment_reference, payment_mode, amount)
    VALUES (_req.user_id, 'pro', 'active', _now, _new_expiry, _req.payment_reference, _req.payment_mode, _req.amount);
  END IF;

  RETURN jsonb_build_object('success', true, 'expires_at', _new_expiry);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.approve_subscription_request(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_subscription_request(uuid, uuid, text, integer) TO service_role;

DROP POLICY IF EXISTS "Public logo access" ON storage.objects;
CREATE POLICY "Users can read own logos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'logos' AND (storage.foldername(name))[1] = (auth.uid())::text);