-- Correctifs issus du second test E2E (12/12/2026)

-- 1. Encaissement atomique.
--    L'application calculait le nouveau « réglé » à partir de sa copie locale de la facture :
--    un avoir enregistré entre-temps était écrasé (réglé 400 000 → 590 000 au lieu de 690 000).
--    Le calcul se fait désormais dans la base, sur la ligne verrouillée.
--    SECURITY INVOKER : les règles d'accès (RLS) s'appliquent, seul le propriétaire peut encaisser.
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
  IF _amount IS NULL OR _amount <= 0 THEN
    RAISE EXCEPTION 'Montant invalide' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO f FROM public.factures WHERE id = _facture_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Facture introuvable' USING ERRCODE = 'P0001';
  END IF;
  IF f.statut = 'Annulée' THEN
    RAISE EXCEPTION 'Cette facture est annulée' USING ERRCODE = 'P0001';
  END IF;

  _du := COALESCE(f.net_a_payer, f.montant_ttc - COALESCE(f.montant_retenue, 0));
  _reste := _du - COALESCE(f.montant_regle, 0);
  IF _reste <= 0 THEN
    RAISE EXCEPTION 'Cette facture est déjà soldée' USING ERRCODE = 'P0001';
  END IF;
  IF _amount > _reste THEN
    RAISE EXCEPTION 'Le montant ne peut pas dépasser le reste dû (% FCFA)', _reste USING ERRCODE = 'P0001';
  END IF;

  _new_regle := COALESCE(f.montant_regle, 0) + _amount;
  _full := _new_regle >= _du;
  _statut := CASE WHEN _full THEN 'Payée' ELSE 'Partielle' END;

  UPDATE public.factures
     SET montant_regle = _new_regle, statut = _statut, mode_paiement = _mode
   WHERE id = f.id;

  INSERT INTO public.journal (user_id, libelle, type, montant, mode_paiement, categorie, date_operation, facture_id)
  VALUES (f.user_id,
          'Paiement ' || CASE WHEN _full THEN 'total' ELSE 'partiel' END || ' facture ' || f.numero,
          'Recette', _amount, _mode, 'Vente', COALESCE(_date, CURRENT_DATE), f.id);

  RETURN jsonb_build_object('numero', f.numero, 'montant_regle', _new_regle, 'reste', _du - _new_regle,
                            'statut', _statut, 'is_fully_paid', _full);
END;
$$;

REVOKE ALL ON FUNCTION public.record_payment(uuid, numeric, text, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_payment(uuid, numeric, text, date) TO authenticated;

-- 2. Numérotation continue des documents fiscaux.
--    Le numéro était réservé par un appel séparé avant l'insertion : un enregistrement refusé
--    laissait un trou (AVO-2026-00001 perdu). Il est désormais attribué dans la même transaction
--    que l'insertion : si elle échoue, le compteur est annulé avec elle.
CREATE OR REPLACE FUNCTION public.assign_doc_numero()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.numero IS NULL OR btrim(NEW.numero) = '' THEN
    NEW.numero := public.next_doc_numero(TG_ARGV[0], TG_ARGV[1]);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_numero ON public.factures;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.factures
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('facture', 'FAC');
DROP TRIGGER IF EXISTS trg_assign_numero ON public.devis;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.devis
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('devis', 'DEV');
DROP TRIGGER IF EXISTS trg_assign_numero ON public.avoirs;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.avoirs
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('avoir', 'AVO');
DROP TRIGGER IF EXISTS trg_assign_numero ON public.recus;
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.recus
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('recu', 'REC');
