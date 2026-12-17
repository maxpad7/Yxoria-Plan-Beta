-- YP-95 : fiche professionnel cliquable — coordonnées des membres d'équipe de classe.
-- Migration additive : 2 colonnes NULL-able avec défaut vide, aucune donnée perdue.
-- À exécuter UNIQUEMENT via phpMyAdmin (Infomaniak), jamais automatiquement.

ALTER TABLE class_team_members
  ADD COLUMN phone VARCHAR(30) NOT NULL DEFAULT '' AFTER email,
  ADD COLUMN work_days VARCHAR(60) NOT NULL DEFAULT '' AFTER phone;

-- Vérifications post-exécution (phpMyAdmin) :
-- SHOW COLUMNS FROM class_team_members;  -- attendre phone + work_days
