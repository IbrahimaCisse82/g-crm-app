-- Nouveaux modules : Fournisseurs & Achats, Stock, Relances (Rapports & TVA ne demande aucune table).
-- Toutes les tables : une ligne par utilisateur, accès réservé au propriétaire (is_owner), montants entiers en FCFA.

-- ============ FOURNISSEURS ============
CREATE TABLE IF NOT EXISTS public.fournisseurs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nom text NOT NULL CHECK (btrim(nom) <> ''),
  telephone text DEFAULT '',
  email text DEFAULT '',
  ninea text DEFAULT '',
  adresse text DEFAULT '',
  notes text DEFAULT '',
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.fournisseurs ENABLE ROW LEVEL SECURITY;
CREATE POLICY fournisseurs_select ON public.fournisseurs FOR SELECT USING (public.is_owner(user_id) AND deleted_at IS NULL);
CREATE POLICY fournisseurs_insert ON public.fournisseurs FOR INSERT WITH CHECK (public.is_owner(user_id));
CREATE POLICY fournisseurs_update ON public.fournisseurs FOR UPDATE USING (public.is_owner(user_id));
CREATE POLICY fournisseurs_delete ON public.fournisseurs FOR DELETE USING (public.is_owner(user_id));
CREATE TRIGGER update_fournisseurs_updated_at BEFORE UPDATE ON public.fournisseurs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ FACTURES D'ACHAT ============
CREATE TABLE IF NOT EXISTS public.factures_achat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  numero text,                                   -- référence interne ACH-AAAA-NNNNN (automatique)
  numero_fournisseur text DEFAULT '',            -- numéro porté par la facture du fournisseur
  fournisseur_id uuid NOT NULL REFERENCES public.fournisseurs(id),
  date_facture date NOT NULL DEFAULT CURRENT_DATE,
  date_echeance date,
  articles jsonb NOT NULL DEFAULT '[]'::jsonb,
  montant_ht numeric NOT NULL DEFAULT 0 CHECK (montant_ht >= 0 AND montant_ht = trunc(montant_ht)),
  montant_tva numeric NOT NULL DEFAULT 0 CHECK (montant_tva >= 0 AND montant_tva = trunc(montant_tva)),
  montant_ttc numeric NOT NULL DEFAULT 0 CHECK (montant_ttc > 0 AND montant_ttc = trunc(montant_ttc)),
  montant_regle numeric NOT NULL DEFAULT 0 CHECK (montant_regle >= 0),
  statut text NOT NULL DEFAULT 'À payer' CHECK (statut IN ('À payer', 'Partielle', 'Payée')),
  notes text DEFAULT '',
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT factures_achat_echeance CHECK (date_echeance IS NULL OR date_echeance >= date_facture)
);
ALTER TABLE public.factures_achat ENABLE ROW LEVEL SECURITY;
CREATE POLICY factures_achat_select ON public.factures_achat FOR SELECT USING (public.is_owner(user_id) AND deleted_at IS NULL);
CREATE POLICY factures_achat_insert ON public.factures_achat FOR INSERT WITH CHECK (public.is_owner(user_id));
CREATE POLICY factures_achat_update ON public.factures_achat FOR UPDATE USING (public.is_owner(user_id));
CREATE POLICY factures_achat_delete ON public.factures_achat FOR DELETE USING (public.is_owner(user_id));
CREATE TRIGGER update_factures_achat_updated_at BEFORE UPDATE ON public.factures_achat FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_assign_numero BEFORE INSERT ON public.factures_achat
  FOR EACH ROW EXECUTE FUNCTION public.assign_doc_numero('achat', 'ACH', 'date_facture');

-- Le fournisseur doit appartenir au même utilisateur
CREATE OR REPLACE FUNCTION public.check_fournisseur_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.fournisseurs WHERE id = NEW.fournisseur_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'Fournisseur introuvable' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_check_fournisseur BEFORE INSERT OR UPDATE OF fournisseur_id ON public.factures_achat
  FOR EACH ROW EXECUTE FUNCTION public.check_fournisseur_owner();

-- Paiements fournisseurs : une dépense au journal, liée à la facture d'achat
ALTER TABLE public.journal ADD COLUMN IF NOT EXISTS facture_achat_id uuid REFERENCES public.factures_achat(id);

CREATE OR REPLACE FUNCTION public.record_purchase_payment(_facture_achat_id uuid, _amount numeric, _mode text, _date date DEFAULT CURRENT_DATE)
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
  INSERT INTO public.journal (user_id, libelle, type, montant, mode_paiement, categorie, date_operation, facture_achat_id)
  VALUES (f.user_id, 'Paiement ' || CASE WHEN _full THEN 'total' ELSE 'partiel' END || ' achat ' || f.numero || ' — ' || COALESCE(_fnom, ''),
          'Dépense', _amount, _mode, 'Achats', COALESCE(_date, CURRENT_DATE), f.id);
  RETURN jsonb_build_object('numero', f.numero, 'montant_regle', _new, 'reste', f.montant_ttc - _new, 'statut', _statut);
END; $$;
REVOKE ALL ON FUNCTION public.record_purchase_payment(uuid, numeric, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_purchase_payment(uuid, numeric, text, date) TO authenticated;

-- Une facture d'achat payée (même en partie) n'est plus modifiable
CREATE OR REPLACE FUNCTION public.lock_facture_achat_after_payment()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF COALESCE(OLD.montant_regle, 0) > 0 AND (
       NEW.montant_ttc IS DISTINCT FROM OLD.montant_ttc OR NEW.montant_ht IS DISTINCT FROM OLD.montant_ht
    OR NEW.fournisseur_id IS DISTINCT FROM OLD.fournisseur_id OR NEW.articles IS DISTINCT FROM OLD.articles
    OR NEW.date_facture IS DISTINCT FROM OLD.date_facture) THEN
    RAISE EXCEPTION 'Cette facture d''achat a déjà été payée en partie : elle ne peut plus être modifiée' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_lock_facture_achat BEFORE UPDATE ON public.factures_achat FOR EACH ROW EXECUTE FUNCTION public.lock_facture_achat_after_payment();

-- ============ STOCK ============
ALTER TABLE public.produits ADD COLUMN IF NOT EXISTS suivi_stock boolean NOT NULL DEFAULT false;
ALTER TABLE public.produits ADD COLUMN IF NOT EXISTS stock_qte numeric NOT NULL DEFAULT 0;
ALTER TABLE public.produits ADD COLUMN IF NOT EXISTS stock_min numeric NOT NULL DEFAULT 0 CHECK (stock_min >= 0);

CREATE TABLE IF NOT EXISTS public.mouvements_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  produit_id uuid NOT NULL REFERENCES public.produits(id),
  type text NOT NULL CHECK (type IN ('Entrée', 'Sortie', 'Inventaire')),
  quantite numeric NOT NULL CHECK (quantite <> 0),
  motif text DEFAULT '',
  reference text DEFAULT '',
  date_mouvement date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mouvements_stock ENABLE ROW LEVEL SECURITY;
CREATE POLICY mouvements_stock_select ON public.mouvements_stock FOR SELECT USING (public.is_owner(user_id));
CREATE POLICY mouvements_stock_insert ON public.mouvements_stock FOR INSERT WITH CHECK (public.is_owner(user_id));
-- Pas de modification ni de suppression : un mouvement se corrige par un autre mouvement (traçabilité).

-- Chaque mouvement met à jour la quantité ; « Inventaire » fixe la quantité comptée (quantite = écart).
CREATE OR REPLACE FUNCTION public.apply_mouvement_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _q numeric;
BEGIN
  SELECT stock_qte INTO _q FROM public.produits WHERE id = NEW.produit_id AND user_id = NEW.user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produit introuvable' USING ERRCODE = 'P0001'; END IF;
  IF NEW.type = 'Sortie' AND NEW.quantite > 0 THEN NEW.quantite := -NEW.quantite; END IF;
  IF NEW.type = 'Entrée' AND NEW.quantite < 0 THEN NEW.quantite := -NEW.quantite; END IF;
  IF _q + NEW.quantite < 0 THEN
    RAISE EXCEPTION 'Stock insuffisant : % disponible(s)', _q USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.produits SET stock_qte = _q + NEW.quantite WHERE id = NEW.produit_id;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_apply_mouvement BEFORE INSERT ON public.mouvements_stock FOR EACH ROW EXECUTE FUNCTION public.apply_mouvement_stock();

-- Sortie automatique à la facturation (lignes dont le nom correspond à un produit suivi en stock)
CREATE OR REPLACE FUNCTION public.stock_sortie_facture()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a jsonb; p record;
BEGIN
  FOR a IN SELECT * FROM jsonb_array_elements(COALESCE(NEW.articles, '[]'::jsonb)) LOOP
    SELECT id INTO p FROM public.produits
     WHERE user_id = NEW.user_id AND suivi_stock AND deleted_at IS NULL AND lower(btrim(nom)) = lower(btrim(a->>'nom')) LIMIT 1;
    IF FOUND AND COALESCE((a->>'quantite')::numeric, 0) > 0 THEN
      INSERT INTO public.mouvements_stock (user_id, produit_id, type, quantite, motif, reference, date_mouvement)
      VALUES (NEW.user_id, p.id, 'Sortie', (a->>'quantite')::numeric, 'Vente', NEW.numero, NEW.date_facture);
    END IF;
  END LOOP;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_stock_sortie AFTER INSERT ON public.factures FOR EACH ROW EXECUTE FUNCTION public.stock_sortie_facture();


-- Modification des lignes d'une facture non payée : on remet le stock des anciennes lignes, on sort les nouvelles
CREATE OR REPLACE FUNCTION public.stock_maj_facture()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a jsonb; p record;
BEGIN
  IF NEW.articles IS NOT DISTINCT FROM OLD.articles AND NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at THEN RETURN NEW; END IF;
  -- 1) retour des anciennes lignes (modification ou archivage)
  IF OLD.deleted_at IS NULL THEN
    FOR a IN SELECT * FROM jsonb_array_elements(COALESCE(OLD.articles, '[]'::jsonb)) LOOP
      SELECT id INTO p FROM public.produits WHERE user_id = OLD.user_id AND suivi_stock AND lower(btrim(nom)) = lower(btrim(a->>'nom')) LIMIT 1;
      IF FOUND AND COALESCE((a->>'quantite')::numeric, 0) > 0 THEN
        INSERT INTO public.mouvements_stock (user_id, produit_id, type, quantite, motif, reference)
        VALUES (OLD.user_id, p.id, 'Entrée', (a->>'quantite')::numeric,
                CASE WHEN NEW.deleted_at IS NOT NULL THEN 'Facture supprimée' ELSE 'Facture modifiée (annulation)' END, OLD.numero);
      END IF;
    END LOOP;
  END IF;
  -- 2) sortie des nouvelles lignes si la facture reste active
  IF NEW.deleted_at IS NULL THEN
    FOR a IN SELECT * FROM jsonb_array_elements(COALESCE(NEW.articles, '[]'::jsonb)) LOOP
      SELECT id INTO p FROM public.produits WHERE user_id = NEW.user_id AND suivi_stock AND deleted_at IS NULL AND lower(btrim(nom)) = lower(btrim(a->>'nom')) LIMIT 1;
      IF FOUND AND COALESCE((a->>'quantite')::numeric, 0) > 0 THEN
        INSERT INTO public.mouvements_stock (user_id, produit_id, type, quantite, motif, reference, date_mouvement)
        VALUES (NEW.user_id, p.id, 'Sortie', (a->>'quantite')::numeric, 'Vente (facture modifiée)', NEW.numero, NEW.date_facture);
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_stock_maj_facture AFTER UPDATE OF articles, deleted_at ON public.factures FOR EACH ROW EXECUTE FUNCTION public.stock_maj_facture();

-- Entrée automatique à l'enregistrement d'une facture d'achat
CREATE OR REPLACE FUNCTION public.stock_entree_achat()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a jsonb; p record;
BEGIN
  FOR a IN SELECT * FROM jsonb_array_elements(COALESCE(NEW.articles, '[]'::jsonb)) LOOP
    SELECT id INTO p FROM public.produits
     WHERE user_id = NEW.user_id AND suivi_stock AND deleted_at IS NULL AND lower(btrim(nom)) = lower(btrim(a->>'nom')) LIMIT 1;
    IF FOUND AND COALESCE((a->>'quantite')::numeric, 0) > 0 THEN
      INSERT INTO public.mouvements_stock (user_id, produit_id, type, quantite, motif, reference, date_mouvement)
      VALUES (NEW.user_id, p.id, 'Entrée', (a->>'quantite')::numeric, 'Achat', NEW.numero, NEW.date_facture);
    END IF;
  END LOOP;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_stock_entree AFTER INSERT ON public.factures_achat FOR EACH ROW EXECUTE FUNCTION public.stock_entree_achat();

-- ============ RELANCES ============
CREATE TABLE IF NOT EXISTS public.relances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  facture_id uuid NOT NULL REFERENCES public.factures(id),
  canal text NOT NULL CHECK (canal IN ('WhatsApp', 'SMS', 'E-mail', 'Appel')),
  note text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.relances ENABLE ROW LEVEL SECURITY;
CREATE POLICY relances_select ON public.relances FOR SELECT USING (public.is_owner(user_id));
CREATE POLICY relances_insert ON public.relances FOR INSERT WITH CHECK (public.is_owner(user_id));

-- ============ ARCHIVAGE : nouvelles tables ============
CREATE OR REPLACE FUNCTION public.archive_record(_table text, _id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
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
  IF _table = 'factures_achat' AND EXISTS (
       SELECT 1 FROM public.factures_achat f WHERE f.id = _id AND f.user_id = _user AND COALESCE(f.montant_regle, 0) > 0) THEN
    RAISE EXCEPTION 'Cette facture d''achat a déjà été payée : elle est conservée.' USING ERRCODE = 'P0001';
  END IF;
  IF _table = 'journal' AND EXISTS (
       SELECT 1 FROM public.journal j WHERE j.id = _id AND j.user_id = _user
          AND (j.facture_id IS NOT NULL OR j.facture_achat_id IS NOT NULL OR j.categorie = 'Encaissement divers')) THEN
    RAISE EXCEPTION 'Cette écriture est liée à une facture ou à un reçu : elle est conservée.' USING ERRCODE = 'P0001';
  END IF;
  IF _table = 'clients' AND (
       EXISTS (SELECT 1 FROM public.factures WHERE client_id = _id AND user_id = _user AND deleted_at IS NULL)
    OR EXISTS (SELECT 1 FROM public.avoirs   WHERE client_id = _id AND user_id = _user)
    OR EXISTS (SELECT 1 FROM public.recus    WHERE client_id = _id AND user_id = _user)) THEN
    RAISE EXCEPTION 'Ce client a des factures, avoirs ou reçus émis : il est conservé.' USING ERRCODE = 'P0001';
  END IF;
  IF _table = 'fournisseurs' AND EXISTS (
       SELECT 1 FROM public.factures_achat WHERE fournisseur_id = _id AND user_id = _user AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'Ce fournisseur a des factures d''achat : il est conservé.' USING ERRCODE = 'P0001';
  END IF;

  CASE _table
    WHEN 'clients'            THEN UPDATE public.clients            SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'produits'           THEN UPDATE public.produits           SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'devis'              THEN UPDATE public.devis              SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'factures'           THEN UPDATE public.factures           SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'journal'            THEN UPDATE public.journal            SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'categories'         THEN UPDATE public.categories         SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'comptes_tresorerie' THEN UPDATE public.comptes_tresorerie SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'fournisseurs'       THEN UPDATE public.fournisseurs       SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    WHEN 'factures_achat'     THEN UPDATE public.factures_achat     SET deleted_at = now() WHERE id = _id AND user_id = _user AND deleted_at IS NULL;
    ELSE RAISE EXCEPTION 'Table non autorisée' USING ERRCODE = 'P0001';
  END CASE;
  GET DIAGNOSTICS _n = ROW_COUNT;
  IF _n = 0 THEN RAISE EXCEPTION 'Élément introuvable ou déjà archivé' USING ERRCODE = 'P0001'; END IF;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.archive_record(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_record(text, uuid) TO authenticated;
