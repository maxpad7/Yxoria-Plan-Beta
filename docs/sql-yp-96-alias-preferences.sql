-- YP-96 — Séparation des préférences du tableau de bord et de l'affichage
--         entre le compte principal et les comptes Alias.
-- À exécuter dans phpMyAdmin (MySQL 8, Infomaniak), UNE FOIS, avant le
-- redéploiement du serveur. Additif pur : aucune donnée n'est modifiée ou
-- supprimée. Rappel bug #1075 : PRIMARY KEY(id) explicite requis.
--
-- Principe : nouvelle colonne nullable `alias_id` sur `dashboard_preferences`
-- et `user_preferences` (NULL = préférences du compte principal, comportement
-- actuel conservé). L'ancienne unicité sur user_id seul est remplacée par une
-- unicité sur (user_id, alias_id) — MySQL traite les NULL comme distincts,
-- ce qui autorise plusieurs Alias pour le même propriétaire.

ALTER TABLE dashboard_preferences
  ADD COLUMN alias_id INT NULL DEFAULT NULL AFTER user_id;

ALTER TABLE dashboard_preferences
  DROP INDEX dashboard_preferences_user_id_key,
  ADD UNIQUE INDEX dashboard_preferences_user_id_alias_id_key (user_id, alias_id);

ALTER TABLE user_preferences
  ADD COLUMN alias_id INT NULL DEFAULT NULL AFTER user_id;

ALTER TABLE user_preferences
  DROP INDEX user_preferences_user_id_key,
  ADD UNIQUE INDEX user_preferences_user_id_alias_id_key (user_id, alias_id);

-- Vérifications après exécution :
--   SHOW COLUMNS FROM dashboard_preferences;   -- alias_id présente
--   SHOW COLUMNS FROM user_preferences;        -- alias_id présente
--   SHOW INDEX FROM dashboard_preferences;     -- unicité (user_id, alias_id)
--   SHOW INDEX FROM user_preferences;          -- unicité (user_id, alias_id)
--
-- Notes :
-- - Les noms d'index supposent la convention Prisma (<table>_<colonne>_key).
--   Si DROP INDEX échoue, vérifier le nom exact via SHOW INDEX FROM <table>;
--   et ajuster la ligne.
-- - Aucune ligne existante n'est touchée : alias_id reste NULL = compte
--   principal, exactement le comportement d'avant la migration.
-- - Ne pas exécuter `prisma migrate` : cette opération est gérée via
--   phpMyAdmin, conformément au processus de déploiement Yxoria.
