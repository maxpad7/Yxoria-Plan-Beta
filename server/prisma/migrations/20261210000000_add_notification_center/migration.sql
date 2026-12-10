-- YP-90B : centre de notifications globales.
--
-- 1. Tables créées
--    - notifications : messages globaux publiés par un administrateur
--      (titre, message, type info|update|important, lien optionnel,
--      épinglage, statut obligatoire, publication, auteur).
--    - notification_reads : état de lecture individuel
--      (notification_id + user_id, unique), suppression en cascade.
--    - app_settings : réglages globaux clé/valeur, seed de la clé
--      academy_url (https://academy.yxoria.ch), modifiable en administration.
--
-- 2. Aucune table ni colonne existante n'est modifiée : opération 100 % additive,
--    aucune perte de données possible.
-- 3. Aucun RLS (MySQL, accès uniquement via le serveur Express authentifié).

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(200) NOT NULL,
  `message` TEXT NOT NULL,
  `type` VARCHAR(20) NOT NULL DEFAULT 'info',
  `link` VARCHAR(500) NULL,
  `is_pinned` BOOLEAN NOT NULL DEFAULT false,
  `is_mandatory` BOOLEAN NOT NULL DEFAULT false,
  `is_published` BOOLEAN NOT NULL DEFAULT false,
  `author_user_id` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  INDEX `notifications_is_published_is_pinned_created_at_idx`(`is_published`, `is_pinned`, `created_at`),
  CONSTRAINT `notifications_author_user_id_fkey` FOREIGN KEY (`author_user_id`)
    REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_reads` (
  `notification_id` INTEGER NOT NULL,
  `user_id` INTEGER NOT NULL,
  `read_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `notification_reads_notification_id_user_id_key`(`notification_id`, `user_id`),
  INDEX `notification_reads_user_id_idx`(`user_id`),
  CONSTRAINT `notification_reads_notification_id_fkey` FOREIGN KEY (`notification_id`)
    REFERENCES `notifications`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `notification_reads_user_id_fkey` FOREIGN KEY (`user_id`)
    REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_settings` (
  `setting_key` VARCHAR(100) NOT NULL,
  `setting_value` TEXT NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,

  CONSTRAINT `app_settings_pkey` PRIMARY KEY (`setting_key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO `app_settings` (`setting_key`, `setting_value`, `updated_at`)
VALUES ('academy_url', 'https://academy.yxoria.ch', CURRENT_TIMESTAMP(3));
