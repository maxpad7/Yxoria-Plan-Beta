-- YP-37 Phase 5 : historique des connexions des comptes Alias.
-- Table nouvelle, aucune modification des tables existantes. Un enregistrement par tentative
-- de connexion (succès ou échec). La suppression d'un Alias supprime son historique (CASCADE).
CREATE TABLE `alias_login_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `alias_id` INTEGER NOT NULL,
    `success` BOOLEAN NOT NULL DEFAULT FALSE,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `alias_login_logs` ADD CONSTRAINT `alias_login_logs_alias_id_fkey`
    FOREIGN KEY (`alias_id`) REFERENCES `user_aliases`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX `alias_login_logs_alias_id_created_at_idx` ON `alias_login_logs`(`alias_id`, `created_at`);
