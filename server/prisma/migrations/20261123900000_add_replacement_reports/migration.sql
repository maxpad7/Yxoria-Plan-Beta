-- YP — Assistant de remplacement, Phase 8 : compte-rendu de remplacement.
-- Nouvelle table autonome ; aucune table existante modifiée.
CREATE TABLE `replacement_reports` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `owner_user_id` INTEGER NOT NULL,
    `alias_id` INTEGER NOT NULL,
    `alias_email` VARCHAR(255) NOT NULL,
    `report_date` VARCHAR(20) NOT NULL,
    `summary` TEXT NOT NULL,
    `important_info` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `replacement_reports_owner_alias_date_key`(`owner_user_id`, `alias_id`, `report_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
