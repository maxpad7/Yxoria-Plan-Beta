-- Mode Enseignant spécialisé / Intervenant (YP-35 Phase 1)
-- Booléen optionnel sur les préférences utilisateur : support technique du mode.
-- NULL = préférence pas encore définie (comportement par défaut : désactivé).
-- Additive, aucune perte de données.
ALTER TABLE "user_preferences" ADD COLUMN IF NOT EXISTS "is_specialist" BOOLEAN;
