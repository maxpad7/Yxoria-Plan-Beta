-- YP-34 Phase 2 : auteur et personnes présentes des observations.
-- Colonnes additives avec valeurs par défaut : compatibilité totale avec les observations existantes.

ALTER TABLE `observations` ADD COLUMN `written_by` VARCHAR(150) NOT NULL DEFAULT '';

ALTER TABLE `observations` ADD COLUMN `present_people` TEXT NOT NULL;
