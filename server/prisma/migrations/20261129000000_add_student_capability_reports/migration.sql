-- YP-68 : sous-onglet « Capacités transversales » du dossier élève.
-- Un bilan est une photographie pédagogique indépendante (élève + année
-- scolaire + semestre + date) avec un texte libre par capacité du PER.
-- Plusieurs bilans par semestre sont autorisés ; aucun bilan existant
-- n'est jamais remplacé ou écrasé.
CREATE TABLE `student_capability_reports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `school_year_id` INTEGER NULL,
    `student_id` INTEGER NOT NULL,
    `semester` INTEGER NOT NULL DEFAULT 1,
    `report_date` VARCHAR(20) NOT NULL,
    `author` VARCHAR(150) NOT NULL DEFAULT '',
    `communication` TEXT NOT NULL,
    `collaboration` TEXT NOT NULL,
    `critical_thinking` TEXT NOT NULL,
    `reflective_approach` TEXT NOT NULL,
    `learning_strategies` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    INDEX `student_capability_reports_user_id_idx`(`user_id`),
    INDEX `student_capability_reports_student_id_idx`(`student_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `student_capability_reports` ADD CONSTRAINT `student_capability_reports_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `student_capability_reports` ADD CONSTRAINT `student_capability_reports_school_year_id_fkey` FOREIGN KEY (`school_year_id`) REFERENCES `school_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `student_capability_reports` ADD CONSTRAINT `student_capability_reports_student_id_fkey` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
