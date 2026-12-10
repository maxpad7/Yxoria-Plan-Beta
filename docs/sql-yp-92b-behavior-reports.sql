-- YP-92B : module Comportement — SQL phpMyAdmin (équivalent migration Prisma
-- 20261211000000_add_behavior_reports). Opération 100 % additive, aucune perte
-- de données. À exécuter UNE SEULE FOIS avant le redéploiement du serveur.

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

-- Comptabilité Prisma : à exécuter dans la même session phpMyAdmin,
-- sinon un futur `migrate deploy` échouera (leçon YP-88C).
INSERT IGNORE INTO `_prisma_migrations`
  (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `applied_steps_count`, `started_at`)
VALUES
  (UUID(), '', NOW(3), '20261211000000_add_behavior_reports', NULL, 1, NOW(3));

-- Vérifications après exécution :
-- SHOW COLUMNS FROM behavior_reports;
-- SHOW INDEX FROM behavior_reports;
-- SELECT migration_name FROM _prisma_migrations ORDER BY started_at DESC LIMIT 1;
