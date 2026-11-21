-- YP-33 Phase 1 : notion de cycle au niveau de la classe.
-- Colonne nullable : les classes existantes ont un cycle vide (rétrocompatibilité totale).
ALTER TABLE "classes" ADD COLUMN IF NOT EXISTS "cycle" TEXT;
