-- Ce que vend l'entreprise : 'produits', 'services' ou 'mixte' (les deux).
-- Choisi à l'accueil ; affine les libellés du catalogue et les modules proposés.
-- Comptes existants : 'mixte' (comportement inchangé).
ALTER TABLE public.entreprises
  ADD COLUMN IF NOT EXISTS activite text NOT NULL DEFAULT 'mixte';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'entreprises_activite_check') THEN
    ALTER TABLE public.entreprises
      ADD CONSTRAINT entreprises_activite_check CHECK (activite IN ('produits','services','mixte'));
  END IF;
END $$;
