-- YP-37 Phase 6 : sécurité avancée des comptes Alias.
-- Colonne additive : horodatage d'invalidation de session. NULL = comportement antérieur
-- (compatibilité totale). Fixé au renouvellement du mot de passe : les sessions Alias
-- ouvertes avant cet instant ne présentent plus le bon jeton et sont refusées.
ALTER TABLE "user_aliases" ADD COLUMN IF NOT EXISTS "sessions_valid_from" TIMESTAMP(3) NULL;
