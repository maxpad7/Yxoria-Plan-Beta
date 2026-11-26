-- YP-52 : différenciation dans les évaluations.
-- Colonnes additives sur grades : status ('graded' | 'not_evaluated' | 'no_requirements') et adapted (Boolean).
-- Défauts rétrocompatibles : toutes les notes existantes deviennent 'graded' / non adaptées. Aucune donnée modifiée ou supprimée.
ALTER TABLE `grades` ADD COLUMN `status` VARCHAR(20) NOT NULL DEFAULT 'graded';
ALTER TABLE `grades` ADD COLUMN `adapted` BOOLEAN NOT NULL DEFAULT false;
