-- YP-98B : instantanés historiques des dossiers de remplacement.
-- Table nouvelle, purement additive : aucune table existante modifiée,
-- aucune donnée supprimée. Le contenu du dossier (informations école,
-- professionnels, contacts familiaux, journaux, suivis, éléments importants)
-- est figé en JSON au moment de la finalisation du remplacement.

CREATE TABLE `replacement_snapshots` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    -- Sans clé étrangère volontairement : l'historique survit à la suppression de l'Alias.
    `alias_id` INTEGER NULL,
    `period_start` VARCHAR(20) NOT NULL,
    `period_end` VARCHAR(20) NOT NULL,
    `class_ids` JSON NOT NULL,
    `class_names` JSON NOT NULL,
    `dossier` JSON NOT NULL,
    `format_version` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `replacement_snapshots_user_id_created_at_idx`(`user_id`, `created_at` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `replacement_snapshots` ADD CONSTRAINT `replacement_snapshots_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
