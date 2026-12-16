CREATE OR REPLACE FUNCTION public.restore_archived(_table text, _id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE _user uuid := auth.uid();
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  CASE _table
    WHEN 'clients' THEN UPDATE public.clients SET deleted_at = NULL WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'produits' THEN UPDATE public.produits SET deleted_at = NULL WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'devis' THEN UPDATE public.devis SET deleted_at = NULL WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'factures' THEN UPDATE public.factures SET deleted_at = NULL WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'journal' THEN UPDATE public.journal SET deleted_at = NULL WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'categories' THEN UPDATE public.categories SET deleted_at = NULL WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'comptes_tresorerie' THEN UPDATE public.comptes_tresorerie SET deleted_at = NULL WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    ELSE RAISE EXCEPTION 'Table non autorisée';
  END CASE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.purge_archived(_table text, _id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE _user uuid := auth.uid();
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  CASE _table
    WHEN 'clients' THEN DELETE FROM public.clients WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'produits' THEN DELETE FROM public.produits WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'devis' THEN DELETE FROM public.devis WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'factures' THEN DELETE FROM public.factures WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'journal' THEN DELETE FROM public.journal WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'categories' THEN DELETE FROM public.categories WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    WHEN 'comptes_tresorerie' THEN DELETE FROM public.comptes_tresorerie WHERE id = _id AND user_id = _user AND deleted_at IS NOT NULL;
    ELSE RAISE EXCEPTION 'Table non autorisée';
  END CASE;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.restore_archived(text, uuid), public.purge_archived(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_archived(text, uuid), public.purge_archived(text, uuid) TO authenticated;

-- Regression tests: the inner exception rolls back all fixtures and claim changes.
DO $tests$
DECLARE
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  archive_id uuid := gen_random_uuid();
  active_id uuid := gen_random_uuid();
  rejected boolean;
  target text;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', owner_id)::text, true);
    INSERT INTO public.categories (id, user_id, nom, type, deleted_at)
      VALUES (archive_id, owner_id, 'Archive security regression', 'Dépense', now()),
             (active_id, owner_id, 'Active security regression', 'Dépense', NULL);

    PERFORM set_config('request.jwt.claim.sub', other_id::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', other_id)::text, true);
    PERFORM public.restore_archived('categories', archive_id);
    IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = archive_id AND deleted_at IS NOT NULL) THEN
      RAISE EXCEPTION 'Cross-owner restoration was allowed';
    END IF;
    PERFORM public.purge_archived('categories', archive_id);
    IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = archive_id) THEN
      RAISE EXCEPTION 'Cross-owner purge was allowed';
    END IF;

    PERFORM set_config('request.jwt.claim.sub', owner_id::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', owner_id)::text, true);
    PERFORM public.purge_archived('categories', active_id);
    IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = active_id) THEN
      RAISE EXCEPTION 'Active record was purged';
    END IF;
    PERFORM public.restore_archived('categories', archive_id);
    IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = archive_id AND deleted_at IS NULL) THEN
      RAISE EXCEPTION 'Owner restoration failed';
    END IF;
    UPDATE public.categories SET deleted_at = now() WHERE id = archive_id;
    PERFORM public.purge_archived('categories', archive_id);
    IF EXISTS (SELECT 1 FROM public.categories WHERE id = archive_id) THEN
      RAISE EXCEPTION 'Owner purge failed';
    END IF;

    FOREACH target IN ARRAY ARRAY['clients','produits','devis','factures','journal','categories','comptes_tresorerie'] LOOP
      PERFORM public.restore_archived(target, NULL);
      PERFORM public.purge_archived(target, NULL);
    END LOOP;
    FOREACH target IN ARRAY ARRAY[NULL::text, 'categories; DELETE FROM public.clients', 'profiles'] LOOP
      rejected := false;
      BEGIN
        PERFORM public.restore_archived(target, NULL);
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Table non autorisée' THEN RAISE; END IF;
        rejected := true;
      END;
      IF NOT rejected THEN RAISE EXCEPTION 'Invalid restoration target was accepted'; END IF;
      rejected := false;
      BEGIN
        PERFORM public.purge_archived(target, NULL);
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'Table non autorisée' THEN RAISE; END IF;
        rejected := true;
      END;
      IF NOT rejected THEN RAISE EXCEPTION 'Invalid purge target was accepted'; END IF;
    END LOOP;

    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claims', '{}', true);
    rejected := false;
    BEGIN
      PERFORM public.restore_archived('categories', NULL);
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'Not authenticated' THEN RAISE; END IF;
      rejected := true;
    END;
    IF NOT rejected THEN RAISE EXCEPTION 'Unauthenticated restoration was accepted'; END IF;
    rejected := false;
    BEGIN
      PERFORM public.purge_archived('categories', NULL);
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'Not authenticated' THEN RAISE; END IF;
      rejected := true;
    END;
    IF NOT rejected THEN RAISE EXCEPTION 'Unauthenticated purge was accepted'; END IF;
    RAISE SQLSTATE 'Z0001' USING MESSAGE = 'Rollback successful archive regression fixtures';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
  END;
END;
$tests$;