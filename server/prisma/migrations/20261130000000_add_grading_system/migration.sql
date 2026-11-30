-- YP-70 : système de notation par classe.
-- 1) classes.grading_system : système d'évaluation de la classe.
--    Défaut 'notes_1_6' = système historique (notes 1 à 6 avec demi-points),
--    toutes les classes existantes sont donc automatiquement migrées sans changement visible.
-- 2) grades.appreciation : appréciation officielle (modes à appréciations),
--    stockée sur la note elle-même ; score reste utilisé pour les notes numériques.
ALTER TABLE `classes` ADD COLUMN `grading_system` VARCHAR(30) NOT NULL DEFAULT 'notes_1_6';
ALTER TABLE `grades` ADD COLUMN `appreciation` VARCHAR(50) NOT NULL DEFAULT '';
