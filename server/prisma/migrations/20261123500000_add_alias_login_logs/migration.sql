-- YP-37 Phase 5 : historique des connexions des comptes Alias.
-- Table nouvelle, aucune modification des tables existantes. Un enregistrement par tentative
-- de connexion (succès ou échec). La suppression d'un Alias supprime son historique (CASCADE).
CREATE TABLE IF NOT EXISTS "alias_login_logs" (
  "id" SERIAL PRIMARY KEY,
  "alias_id" INT NOT NULL REFERENCES "user_aliases"("id") ON DELETE CASCADE,
  "success" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "alias_login_logs_alias_id_created_at_idx" ON "alias_login_logs"("alias_id", "created_at" DESC);
