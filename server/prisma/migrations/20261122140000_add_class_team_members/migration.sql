-- YP-34 Phase 1 : équipe de classe, membres (rôle + nom) liés à une classe.
-- Table minimale, suppression en cascade avec la classe.
-- Aucune donnée existante n'est modifiée ou supprimée.

CREATE TABLE `class_team_members` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `class_id` INTEGER NOT NULL,
    `role` VARCHAR(50) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `class_team_members_user_id_idx`(`user_id`),
    INDEX `class_team_members_class_id_idx`(`class_id`),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `class_team_members` ADD CONSTRAINT `class_team_members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `class_team_members` ADD CONSTRAINT `class_team_members_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
