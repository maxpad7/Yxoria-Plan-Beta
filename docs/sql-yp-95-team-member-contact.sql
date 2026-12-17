-- ============================================================
-- YP-95 : fiche professionnel cliquable (téléphone, jours de travail)
-- Base de données : MySQL 8 (Infomaniak) — à exécuter via phpMyAdmin.
-- Migration strictement additive : aucune donnée modifiée ou supprimée.
-- Le champ email existe déjà (missions précédentes) ; seuls phone et
-- work_days sont ajoutés ici.
--
-- Note Infomaniak (leçon bug #1075) : PRIMARY KEY explicite requis sur toute
-- colonne AUTO_INCREMENT — sans objet ici (aucune nouvelle table).
-- ============================================================

ALTER TABLE class_team_members
  ADD COLUMN phone VARCHAR(30) NOT NULL DEFAULT '' AFTER email,
  ADD COLUMN work_days VARCHAR(60) NOT NULL DEFAULT '' AFTER phone;

-- ============================================================
-- Vérifications post-exécution (phpMyAdmin) :
--   SHOW COLUMNS FROM class_team_members;
--   -- attendre : phone VARCHAR(30) DEFAULT ''
--   -- attendre : work_days VARCHAR(60) DEFAULT ''
--
-- Valeurs de work_days : liste de jours en minuscules séparés par des
-- virgules, ex. « lun,mar,mer » (lundi → vendredi). Vide = non renseigné.
-- ============================================================
