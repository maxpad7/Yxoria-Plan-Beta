-- YP-68 v2 : titre facultatif du bilan des capacités transversales.
-- Ajout additif d'une colonne, aucune donnée existante modifiée.
ALTER TABLE `student_capability_reports`
    ADD COLUMN `title` VARCHAR(255) NOT NULL DEFAULT '';