-- YP-96B : unicité réelle des préférences (compte principal + Alias).
-- Migration de documentation : les modifications ci-dessous ont DÉJÀ été
-- appliquées manuellement sur MySQL Infomaniak via phpMyAdmin
-- (docs/sql-yp-96b-alias-preferences-unique.sql). Elles sont enregistrées ici
-- pour que le dépôt reflète l'état réel de la base.
--
-- Sentinelle : alias_id = 0 désigne le compte principal, > 0 un Alias.
-- L'unicité (user_id, alias_id) devient réellement contraignante (un index
-- unique MySQL n'oblige pas l'unicité des NULL).

ALTER TABLE `dashboard_preferences` ADD COLUMN `alias_id` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `dashboard_preferences` DROP INDEX `dashboard_preferences_user_id_key`,
  ADD UNIQUE INDEX `dashboard_preferences_user_id_alias_id_key`(`user_id`, `alias_id`);

ALTER TABLE `user_preferences` ADD COLUMN `alias_id` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `user_preferences` DROP INDEX `user_preferences_user_id_key`,
  ADD UNIQUE INDEX `user_preferences_user_id_alias_id_key`(`user_id`, `alias_id`);
