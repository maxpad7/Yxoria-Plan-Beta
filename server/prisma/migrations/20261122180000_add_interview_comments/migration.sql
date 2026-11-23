-- YP — Assistant de remplacement, Phase 4 : commentaires d'entretien.
-- Table nouvelle, aucune modification des tables existantes.
CREATE TABLE `interview_comments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `interview_id` INTEGER NOT NULL,
    `user_id` INTEGER NOT NULL,
    `author` VARCHAR(150) NOT NULL DEFAULT '',
    `role` VARCHAR(60) NOT NULL DEFAULT '',
    `comment_date` VARCHAR(20) NOT NULL DEFAULT '',
    `comment_time` VARCHAR(10) NOT NULL DEFAULT '',
    `content` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `interview_comments` ADD CONSTRAINT `interview_comments_interview_id_fkey`
    FOREIGN KEY (`interview_id`) REFERENCES `interviews`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `interview_comments` ADD CONSTRAINT `interview_comments_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX `interview_comments_interview_id_idx` ON `interview_comments`(`interview_id`);
CREATE INDEX `interview_comments_user_id_idx` ON `interview_comments`(`user_id`);
