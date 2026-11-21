-- YP-37 Phase 3 : classes accessibles par le compte Alias.
-- Colonne additive sur user_aliases uniquement. NULL = toutes les classes (compatibilité Phase 1/2),
-- tableau vide = aucune classe. Idempotent (colonnne ajoutée seulement si absente).
ALTER TABLE "user_aliases" ADD COLUMN IF NOT EXISTS "allowed_classes" JSON NULL;
