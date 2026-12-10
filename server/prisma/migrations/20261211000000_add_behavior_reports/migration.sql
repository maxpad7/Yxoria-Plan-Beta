-- YP-92B : module Comportement — bilans comportementaux datés par élève.
--
-- 1. Table créée
--    - behavior_reports : historique comportemental d'un élève, conservé
--      sur plusieurs années (date, type positive|watch|incident|information,
--      contenu libre, auteur, indicateur « important pour le remplaçant »).
--    - class_id nullable (NULL = élève sans classe active) : la suppression
--      d'une classe ne perd aucun bilan (ON DELETE SET NULL).
--    - school_year_id nullable, mémorisé pour traçabilité ; jamais utilisé
--      en filtre de lecture (leçon YP-86J).
--    - Suppression en cascade depuis users et students.
--
-- 2. Aucune table ni colonne existante n'est modifiée : opération 100 % additive,
--    aucune perte de données possible.
-- 3. Aucun RLS (MySQL, accès uniquement via le serveur Express authentifié).

CREATE TABLE IF NOT EXISTS `behavior_reports` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `user_id` INTEGER NOT NULL,
  `student_id` INTEGER NOT NULL,
  `class_id` INTEGER NULL,
  `school_year_id` INTEGER NULL,
  `report_date` VARCHAR(20) NOT NULL,
  `type` VARCHAR(20) NOT NULL DEFAULT 'information',
  `content` TEXT NOT NULL,
  `author` VARCHAR(150) NOT NULL DEFAULT '',
  `important_for_replacement` BOOLEAN NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  INDEX `behavior_reports_student_id_idx`(`student_id`),
  INDEX `behavior_reports_user_id_idx`(`user_id`),
  CONSTRAINT `behavior_reports_user_id_fkey` FOREIGN KEY (`user_id`)
    REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `behavior_reports_student_id_fkey` FOREIGN KEY (`student_id`)
    REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `behavior_reports_class_id_fkey` FOREIGN KEY (`class_id`)
    REFERENCES `classes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `behavior_reports_school_year_id_fkey` FOREIGN KEY (`school_year_id`)
    REFERENCES `school_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
