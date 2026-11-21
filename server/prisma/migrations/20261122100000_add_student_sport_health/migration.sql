-- YP-29 : Rubrique « Sport et santé » du dossier élève.
-- Colonnes texte avec valeur par défaut vide : compatibilité totale, aucun élève existant n'est modifié.
-- Latéralité + pointure stockées ici (utilisées plus tard par YP-30, pas d'export dans ce ticket).

ALTER TABLE `students` ADD COLUMN `allergies` TEXT NOT NULL DEFAULT '';
ALTER TABLE `students` ADD COLUMN `medical_history` TEXT NOT NULL DEFAULT '';
ALTER TABLE `students` ADD COLUMN `special_diet` TEXT NOT NULL DEFAULT '';
ALTER TABLE `students` ADD COLUMN `shoe_size` VARCHAR(10) NOT NULL DEFAULT '';
ALTER TABLE `students` ADD COLUMN `swimming_level` VARCHAR(20) NOT NULL DEFAULT '';
ALTER TABLE `students` ADD COLUMN `ski_level` VARCHAR(20) NOT NULL DEFAULT '';
ALTER TABLE `students` ADD COLUMN `laterality` VARCHAR(20) NOT NULL DEFAULT '';
