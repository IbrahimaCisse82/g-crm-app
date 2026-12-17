-- Modules activés par l'entreprise (choisis à l'inscription, modifiables dans « Entreprise & modules »).
-- NULL = tous les modules actifs (comptes existants : rien ne change pour eux).
ALTER TABLE public.entreprises ADD COLUMN IF NOT EXISTS modules text[];
