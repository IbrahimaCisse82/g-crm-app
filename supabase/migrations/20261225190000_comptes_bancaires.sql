-- Comptes bancaires dans la trésorerie.
-- 1. Un compte de trésorerie est soit Mobile Money (comptes existants), soit bancaire.
--    Pour un compte bancaire, « operateur » contient le nom de la banque et « numero » le numéro de compte.
-- 2. Les paiements de factures et d'achats peuvent indiquer le compte utilisé (journal.compte),
--    pour savoir sur quel compte bancaire (ou Mobile Money) l'argent est entré ou sorti.
-- Aucune donnée existante n'est modifiée : les comptes existants restent « mobile_money »,
-- les écritures existantes gardent leur compte (vide = affectation selon le mode de paiement).

ALTER TABLE public.comptes_tresorerie
  ADD COLUMN IF NOT EXISTS type_compte text NOT NULL DEFAULT 'mobile_money';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'comptes_tresorerie_type_compte_check') THEN
    ALTER TABLE public.comptes_tresorerie
      ADD CONSTRAINT comptes_tresorerie_type_compte_check CHECK (type_compte IN ('mobile_money', 'banque'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Paiement d'une facture : même règle qu'avant, plus le compte (facultatif)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.record_payment(uuid, numeric, text, date);

CREATE OR REPLACE FUNCTION public.record_payment(
  _facture_id uuid,
  _amount numeric,
  _mode text,
  _date date DEFAULT CURRENT_DATE,
  _compte text DEFAULT NULL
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

  INSERT INTO public.journal (user_id, libelle, type, montant, mode_paiement, categorie, date_operation, facture_id, compte)
  VALUES (f.user_id,
          'Paiement ' || CASE WHEN _full THEN 'total' ELSE 'partiel' END || ' facture ' || f.numero,
          'Recette', _amount, _mode, 'Vente', COALESCE(_date, CURRENT_DATE), f.id, NULLIF(trim(COALESCE(_compte, '')), ''));

  RETURN jsonb_build_object('numero', f.numero, 'montant_regle', _new_regle, 'reste', round(_du - _new_regle),
                            'statut', _statut, 'is_fully_paid', _full);
END;
$$;
REVOKE ALL ON FUNCTION public.record_payment(uuid, numeric, text, date, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid, numeric, text, date, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Paiement d'une facture d'achat : même règle qu'avant, plus le compte (facultatif)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.record_purchase_payment(uuid, numeric, text, date);

CREATE OR REPLACE FUNCTION public.record_purchase_payment(
  _facture_achat_id uuid,
  _amount numeric,
  _mode text,
  _date date DEFAULT CURRENT_DATE,
  _compte text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  f public.factures_achat%ROWTYPE;
  _reste numeric; _new numeric; _full boolean; _statut text; _fnom text;
BEGIN
  IF _amount IS NULL OR _amount <= 0 OR _amount <> trunc(_amount) THEN
    RAISE EXCEPTION 'Montant invalide : un nombre entier de FCFA est attendu' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO f FROM public.factures_achat WHERE id = _facture_achat_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Facture d''achat introuvable' USING ERRCODE = 'P0001'; END IF;
  IF COALESCE(_date, CURRENT_DATE) < f.date_facture OR COALESCE(_date, CURRENT_DATE) > CURRENT_DATE THEN
    RAISE EXCEPTION 'Date de paiement invalide' USING ERRCODE = 'P0001';
  END IF;
  _reste := f.montant_ttc - COALESCE(f.montant_regle, 0);
  IF _reste <= 0 THEN RAISE EXCEPTION 'Cette facture d''achat est déjà payée' USING ERRCODE = 'P0001'; END IF;
  IF _amount > _reste THEN RAISE EXCEPTION 'Le montant ne peut pas dépasser le reste à payer (% FCFA)', _reste USING ERRCODE = 'P0001'; END IF;
  _new := COALESCE(f.montant_regle, 0) + _amount;
  _full := _new >= f.montant_ttc;
  _statut := CASE WHEN _full THEN 'Payée' ELSE 'Partielle' END;
  UPDATE public.factures_achat SET montant_regle = _new, statut = _statut WHERE id = f.id;
  SELECT nom INTO _fnom FROM public.fournisseurs WHERE id = f.fournisseur_id;
  INSERT INTO public.journal (user_id, libelle, type, montant, mode_paiement, categorie, date_operation, facture_achat_id, compte)
  VALUES (f.user_id, 'Paiement ' || CASE WHEN _full THEN 'total' ELSE 'partiel' END || ' achat ' || f.numero || ' — ' || COALESCE(_fnom, ''),
          'Dépense', _amount, _mode, 'Achats', COALESCE(_date, CURRENT_DATE), f.id, NULLIF(trim(COALESCE(_compte, '')), ''));
  RETURN jsonb_build_object('numero', f.numero, 'montant_regle', _new, 'reste', f.montant_ttc - _new, 'statut', _statut);
END; $$;
REVOKE ALL ON FUNCTION public.record_purchase_payment(uuid, numeric, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_purchase_payment(uuid, numeric, text, date, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
