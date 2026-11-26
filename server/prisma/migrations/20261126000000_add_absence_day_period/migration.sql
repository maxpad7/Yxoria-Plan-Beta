-- YP-49 : gestion des absences en demi-journées.
-- Colonne additive sur absences : day_period ('full' | 'am' | 'pm').
-- Défaut rétrocompatible : toutes les absences existantes deviennent 'full' (journée complète). Aucune donnée modifiée ou supprimée.
ALTER TABLE `absences` ADD COLUMN `day_period` VARCHAR(20) NOT NULL DEFAULT 'full';
