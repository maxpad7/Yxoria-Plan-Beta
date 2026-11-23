-- YP-37 Phase 3 : classes accessibles par le compte Alias.
-- Colonne additive sur user_aliases uniquement. NULL = toutes les classes (compatibilité Phase 1/2),
-- tableau vide = aucune classe.
ALTER TABLE `user_aliases` ADD COLUMN `allowed_classes` JSON NULL;
