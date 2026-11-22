-- YP-37 : règles finales des comptes Alias (2 Alias max : 1 permanent + 1 temporaire).
-- Colonnes additives uniquement : NULL = comportement antérieur (compatibilité totale,
-- aucun Alias existant modifié ni supprimé).
-- alias_kind  : 'permanent' | 'temporary' | NULL (NULL = Alias antérieur, compté comme permanent).
-- read_only   : TRUE = lecture seule (obligatoire pour un permanent) ; NULL = modifiable.
-- expires_at  : date de fin d'un Alias temporaire (max 30 jours) ; NULL pour un permanent.
ALTER TABLE "user_aliases" ADD COLUMN IF NOT EXISTS "alias_kind" VARCHAR(16) NULL;
ALTER TABLE "user_aliases" ADD COLUMN IF NOT EXISTS "read_only" BOOLEAN NULL;
ALTER TABLE "user_aliases" ADD COLUMN IF NOT EXISTS "expires_at" TIMESTAMP(3) NULL;
