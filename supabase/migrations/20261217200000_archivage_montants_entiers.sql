-- Correctifs issus du test d'écriture sur base vide (17/12/2026)

-- 1. Archivage (« Supprimer ») : refusé partout avec « Vous n'avez pas les droits » (42501).
--    Les règles de lecture n'affichent que les lignes non archivées (deleted_at IS NULL) ;
--    Postgres refuse donc une mise à jour qui ferait disparaître la ligne de la vue de l'utilisateur.
--    L'archivage passe désormais par une fonction contrôlée : propriétaire uniquement,
--    et jamais sur une pièce qui doit être conservée.
CREATE OR REPLACE FUNCTION public.archive_record(_table text, _id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _user uuid := auth.uid();
  _n int;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;

  IF _table = 'factures' AND EXISTS (
       SELECT 1 FROM public.factures f WHERE f.id = _id AND f.user_id = _user
          AND (COALESCE(f.montant_regle, 0) > 0 OR f.statut IN ('Payée', 'Partielle')
               OR EXISTS (SELECT 1 FROM public.avoirs a WHERE a.facture_id = f.id))) THEN
    RAISE EXCEPTION 'Cette facture a reçu un paiement ou un avoir : elle est conservée (émettez un avoir pour l''annuler).' USING ERRCODE = 'P0001';
  END IF;
  IF _table = 'journal' AND EXISTS (
       SELECT 1 FROM public.journal j WHERE j.id = _id AND j.user_id = _user
          AND (j.facture_id IS NOT NULL OR j.categorie = 'Encaissement divers')) THEN
    RAISE EXCEPTION 'Cette écriture est liée à une facture ou à un reçu émis : elle est conservée.' USING ERRCODE = 'P0001';
  END IF;
  IF _table = 'clients' AND (
       EXISTS (SELECT 1 FROM public.factures WHERE client_id = _id AND user_id = _user AND deleted_at IS NULL)
    OR EXISTS (SELECT 1 FROM public.avoirs   WHERE client_id = _id AND user_id = _user)
    OR EXISTS (SELECT 1 FROM public.recus    WHERE client_id = _id AND user_id = _user)) THEN
    RAISE EXCEPTION 'Ce client a des factures, avoirs ou reçus émis : il est conservé.' USING ERRCODE = 'P0001';
  END IF;

  CASE _table
    WHEN 'clients'            THEN UPDATE public.clients            SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'produits'           THEN UPDATE public.produits           SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'devis'              THEN UPDATE public.devis              SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'factures'           THEN UPDATE public.factures           SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'journal'            THEN UPDATE public.journal            SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'categories'         THEN UPDATE public.categories         SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'comptes_tresorerie' THEN UPDATE public.comptes_tresorerie SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    ELSE RAISE EXCEPTION 'Table non autorisée' USING ERRCODE = 'P0001';
  END CASE;
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n = 0 THEN RAISE EXCEPTION 'Élément introuvable ou déjà archivé' USING ERRCODE = 'P0001'; END IF;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.archive_record(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_record(text, uuid) TO authenticated;

-- 2. Encaissement : on raisonne en francs entiers (un reliquat de centimes ne bloque plus une facture).
CREATE OR REPLACE FUNCTION public.record_payment(
  _facture_id uuid,
  _amount numeric,
  _mode text,
  _date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  f public.factures%ROWTYPE;
  _du numeric;
  _reste numeric;
  _new_regle numeric;
  _statut text;
  _full boolean;
BEGIN
  IF _amount IS NULL OR _amount <= 0 OR _amount <> trunc(_amount) THEN
    RAISE EXCEPTION 'Montant invalide : un nombre entier de FCFA est attendu' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO f FROM public.factures WHERE id = _facture_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Facture introuvable' USING ERRCODE = 'P0001';
  END IF;
  IF f.statut = 'Annulée' THEN
    RAISE EXCEPTION 'Cette facture est annulée' USING ERRCODE = 'P0001';
  END IF;

  _du := round(COALESCE(f.net_a_payer, f.montant_ttc - COALESCE(f.montant_retenue, 0)));
  _reste := round(_du - COALESCE(f.montant_regle, 0));
  IF _reste <= 0 THEN
    RAISE EXCEPTION 'Cette facture est déjà soldée' USING ERRCODE = 'P0001';
  END IF;
  IF _amount > _reste THEN
    RAISE EXCEPTION 'Le montant ne peut pas dépasser le reste dû (% FCFA)', _reste USING ERRCODE = 'P0001';
  END IF;

  _new_regle := COALESCE(f.montant_regle, 0) + _amount;
  _full := round(_du - _new_regle) <= 0;
  _statut := CASE WHEN _full THEN 'Payée' ELSE 'Partielle' END;

  UPDATE public.factures
     SET montant_regle = _new_regle, statut = _statut, mode_paiement = _mode
   WHERE id = f.id;

  INSERT INTO public.journal (user_id, libelle, type, montant, mode_paiement, categorie, date_operation, facture_id)
  VALUES (f.user_id,
          'Paiement ' || CASE WHEN _full THEN 'total' ELSE 'partiel' END || ' facture ' || f.numero,
          'Recette', _amount, _mode, 'Vente', COALESCE(_date, CURRENT_DATE), f.id);

  RETURN jsonb_build_object('numero', f.numero, 'montant_regle', _new_regle, 'reste', round(_du - _new_regle),
                            'statut', _statut, 'is_fully_paid', _full);
END;
$$;
REVOKE ALL ON FUNCTION public.record_payment(uuid, numeric, text, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid, numeric, text, date) TO authenticated;

-- 3. Le franc CFA n'a pas de centimes : prix, soldes et montants des pièces sont entiers.
--    NOT VALID : s'applique à toute nouvelle saisie sans toucher aux lignes existantes.
ALTER TABLE public.produits           ADD CONSTRAINT produits_prix_entier          CHECK (prix = trunc(prix)) NOT VALID;
ALTER TABLE public.comptes_tresorerie ADD CONSTRAINT comptes_solde_entier          CHECK (solde = trunc(solde)) NOT VALID;
ALTER TABLE public.devis              ADD CONSTRAINT devis_montants_entiers        CHECK (montant_ht = trunc(montant_ht) AND montant_tva = trunc(montant_tva) AND montant_ttc = trunc(montant_ttc)) NOT VALID;
ALTER TABLE public.factures           ADD CONSTRAINT factures_montants_entiers     CHECK (montant_ht = trunc(montant_ht) AND montant_tva = trunc(montant_tva) AND montant_ttc = trunc(montant_ttc)) NOT VALID;
ALTER TABLE public.avoirs             ADD CONSTRAINT avoirs_montants_entiers       CHECK (montant_ht = trunc(montant_ht) AND montant_tva = trunc(montant_tva) AND montant_ttc = trunc(montant_ttc)) NOT VALID;
ALTER TABLE public.recus              ADD CONSTRAINT recus_montant_entier          CHECK (montant = trunc(montant)) NOT VALID;
