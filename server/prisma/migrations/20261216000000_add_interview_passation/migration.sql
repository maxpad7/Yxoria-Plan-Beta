-- YP-94G : intégration des entretiens aux passations et aux archives.
-- Migration strictement additive : deux colonnes nullable + un index unique
-- composite (idempotence des imports de passation). Aucune donnée modifiée.

ALTER TABLE `interviews` ADD COLUMN `source_author` VARCHAR(255) NULL;

ALTER TABLE `interviews` ADD COLUMN `passation_key` VARCHAR(150) NULL;

ALTER TABLE `interviews` ADD UNIQUE INDEX `interviews_user_id_passation_key_unique`(`user_id`, `passation_key`);
