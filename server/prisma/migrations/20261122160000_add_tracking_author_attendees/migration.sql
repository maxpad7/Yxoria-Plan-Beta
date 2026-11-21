-- YP-34 Phase 3 : auteur et présents sur les suivis
-- Colonnes additives (compatibilité anciens suivis : valeurs vides par défaut)
ALTER TABLE `trackings` ADD COLUMN `written_by` VARCHAR(150) NOT NULL DEFAULT '';
ALTER TABLE `trackings` ADD COLUMN `present_people` TEXT NOT NULL;
