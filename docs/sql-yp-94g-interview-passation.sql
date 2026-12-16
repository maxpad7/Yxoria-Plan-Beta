-- ============================================================
-- YP-94G — Intégration des entretiens aux passations et archives
-- SQL phpMyAdmin (Infomaniak, MySQL 8) — à exécuter AVANT le déploiement
-- du serveur. Strictement additif : aucune donnée modifiée ou supprimée.
--
-- Note bug #1075 : pas de CREATE TABLE ici (colonnes ajoutées sur la
-- table existante `interviews`, déjà conforme PRIMARY KEY/AUTO_INCREMENT).
--
-- Colonnes :
--   source_author  VARCHAR(255) NULL — auteur historique de l'entretien
--                  (nom résolu côté serveur à l'export, préservé à l'import ;
--                  le nouvel enseignant n'est jamais présenté comme auteur).
--   passation_key  VARCHAR(150) NULL — clé de provenance stable
--                  (iv_<id source>_<created_at source>), permet de ne jamais
--                  dupliquer un entretien lors d'un ré-import du même fichier.
-- Index unique composite : (user_id, passation_key) — l'idempotence est
-- scoped par compte importateur. Les lignes NULL (entretiens créés
-- normalement dans l'app) ne sont pas concernées (MySQL tolère plusieurs
-- NULL dans un index unique).
-- ============================================================

ALTER TABLE `interviews` ADD COLUMN `source_author` VARCHAR(255) NULL;

ALTER TABLE `interviews` ADD COLUMN `passation_key` VARCHAR(150) NULL;

ALTER TABLE `interviews` ADD UNIQUE INDEX `interviews_user_id_passation_key_unique`(`user_id`, `passation_key`);

-- Vérification post-exécution :
-- SHOW COLUMNS FROM interviews LIKE 'source_author';
-- SHOW COLUMNS FROM interviews LIKE 'passation_key';
-- SHOW INDEX FROM interviews WHERE Key_name = 'interviews_user_id_passation_key_unique';
