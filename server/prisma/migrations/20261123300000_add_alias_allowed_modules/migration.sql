-- YP-37 Phase 2 : modules accessibles pour un compte Alias.
-- Liste des clés de modules autorisés (JSON). NULL = tous les modules (comportement Phase 1,
-- compatibilité totale avec les Alias existants). Tableau vide = aucun module (tableau de bord seul).
-- Colonne additive : aucune donnée existante n'est modifiée.
ALTER TABLE "user_aliases" ADD COLUMN IF NOT EXISTS "allowed_modules" JSON NULL;
