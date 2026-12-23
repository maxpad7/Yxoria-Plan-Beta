-- YP-96B — Unicité réelle des préférences (compte principal + Alias).
-- Remplace le script YP-96 (docs/sql-yp-96-alias-preferences.sql), JAMAIS
-- exécuté sur Infomaniak : ne pas appliquer les deux, celui-ci suffit.
-- À exécuter dans phpMyAdmin (MySQL 8), UNE FOIS, avant le redéploiement.
-- Additif pur : aucune donnée supprimée ni réinitialisée.
--
-- Principe : MySQL n'oblige pas l'unicité des NULL dans un index unique.
-- La sentinelle alias_id = 0 (NOT NULL) désigne le compte principal :
-- l'unicité (user_id, alias_id) devient réellement contraignante pour
-- le principal comme pour chaque Alias (deux 0 identiques = refus MySQL).

-- ── dashboard_preferences ────────────────────────────────────────────
ALTER TABLE dashboard_preferences
  ADD COLUMN alias_id INT NOT NULL DEFAULT 0 AFTER user_id;

ALTER TABLE dashboard_preferences
  DROP INDEX dashboard_preferences_user_id_key,
  ADD UNIQUE INDEX dashboard_preferences_user_id_alias_id_key (user_id, alias_id);

-- ── user_preferences ─────────────────────────────────────────────────
ALTER TABLE user_preferences
  ADD COLUMN alias_id INT NOT NULL DEFAULT 0 AFTER user_id;

ALTER TABLE user_preferences
  DROP INDEX user_preferences_user_id_key,
  ADD UNIQUE INDEX user_preferences_user_id_alias_id_key (user_id, alias_id);

-- ── Vérifications PRÉALABLES (avant l'exécution) ─────────────────────
--   SELECT user_id, COUNT(*) c FROM dashboard_preferences GROUP BY user_id HAVING c > 1;
--   SELECT user_id, COUNT(*) c FROM user_preferences      GROUP BY user_id HAVING c > 1;
-- Résultat attendu : 0 ligne. Si des doublons user_id existent, NE PAS
-- exécuter la migration : les signaler (voir livrable YP-96B, § 3) — les
-- lignes en trop bloqueraient la création de l'index unique.

-- ── Vérifications POST-migration ─────────────────────────────────────
--   SHOW COLUMNS FROM dashboard_preferences;   -- alias_id, NOT NULL, défaut 0
--   SHOW COLUMNS FROM user_preferences;        -- alias_id, NOT NULL, défaut 0
--   SHOW INDEX FROM dashboard_preferences;     -- unicité (user_id, alias_id)
--   SHOW INDEX FROM user_preferences;          -- unicité (user_id, alias_id)
--   SELECT COUNT(*) FROM dashboard_preferences WHERE alias_id IS NULL;  -- 0
--   SELECT COUNT(*) FROM user_preferences      WHERE alias_id IS NULL;  -- 0
-- Test du refus de doublon (sur un compte de test, puis ROLLBACK impossible
-- en MySQL : ne le faire qu'en connaissance de cause) :
--   INSERT INTO dashboard_preferences (user_id, widgets) VALUES (<id_test>, '[]');
--   -- deuxième INSERT identique → erreur 1062 Duplicate entry attendue.
--
-- Notes :
-- - Noms d'index issus de la migration initiale 20261026000000 (source
--   vérifiée). Si DROP INDEX échoue, vérifier via SHOW INDEX FROM <table>.
-- - DEFAULT 0 : chaque ligne existante devient automatiquement
--   « compte principal », fidèle à son propriétaire d'origine.
-- - alias_id est volontairement sans clé étrangère (sentinelle 0 sans
--   correspondance possible dans users ; l'intégrité est portée par le code).
-- - Ne pas exécuter `prisma migrate` : opération gérée via phpMyAdmin.
