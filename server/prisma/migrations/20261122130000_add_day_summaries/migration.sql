-- YP-32 complément : résumés de journée du Carnet, liés au compte utilisateur.
-- Table minimale, unicité (user_id, summary_date) : un résumé par date.
-- Aucune donnée existante n'est modifiée ou supprimée.

CREATE TABLE `day_summaries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `summary_date` VARCHAR(10) NOT NULL,
    `content` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `day_summaries_user_id_idx`(`user_id`),
    UNIQUE INDEX `day_summaries_user_id_summary_date_key`(`user_id`, `summary_date`),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `day_summaries` ADD CONSTRAINT `day_summaries_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
