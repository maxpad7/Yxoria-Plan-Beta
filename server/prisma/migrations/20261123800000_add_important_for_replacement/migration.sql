-- YP — Assistant de remplacement, Phase 5 : statut « Important pour le remplaçant ».
-- Colonne additive NULL sur les 4 tables concernées ; NULL = comportement antérieur (compat totale).
ALTER TABLE "carnet_notes" ADD COLUMN IF NOT EXISTS "important_for_replacement" BOOLEAN NULL;
ALTER TABLE "observations" ADD COLUMN IF NOT EXISTS "important_for_replacement" BOOLEAN NULL;
ALTER TABLE "tracking" ADD COLUMN IF NOT EXISTS "important_for_replacement" BOOLEAN NULL;
ALTER TABLE "interviews" ADD COLUMN IF NOT EXISTS "important_for_replacement" BOOLEAN NULL;
