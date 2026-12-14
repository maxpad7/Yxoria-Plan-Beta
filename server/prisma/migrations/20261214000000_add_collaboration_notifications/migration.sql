-- YP-93C : notifications collaboratives ciblées (une ligne par destinataire).
--
-- 1. Table créée
--    - collaboration_notifications : notification destinée aux utilisateurs
--      partageant une même classe (recipient, sender, class, student optionnel,
--      module fermé, record_id, action created|updated, title/body génériques,
--      link, read_at). Totalement séparée des annonces administrateur
--      (notifications / notification_reads), qui restent inchangées.
--
-- 2. Aucune table ni colonne existante n'est modifiée : opération 100 % additive,
--    aucune perte de données possible.
-- 3. Suppressions en cascade depuis users / classes / students : la table est
--    secondaire et ne doit jamais empêcher la suppression d'une donnée
--    pédagogique. La suppression d'une notification n'a jamais d'effet inverse.
-- 4. Aucun RLS (MySQL, accès uniquement via le serveur Express authentifié).

CREATE TABLE `collaboration_notifications` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `recipient_user_id` INTEGER NOT NULL,
  `sender_user_id` INTEGER NOT NULL,
  `class_id` INTEGER NOT NULL,
  `student_id` INTEGER NULL,
  `module` VARCHAR(30) NOT NULL,
  `record_id` INTEGER NOT NULL,
  `action` VARCHAR(20) NOT NULL DEFAULT 'created',
  `title` VARCHAR(200) NOT NULL,
  `body` TEXT NOT NULL,
  `link` VARCHAR(500) NULL,
  `idempotency_key` VARCHAR(100) NULL,
  `read_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`),
  UNIQUE INDEX `collab_notifications_intent_unique` (`sender_user_id`, `recipient_user_id`, `idempotency_key`),
  INDEX `collaboration_notifications_recipient_user_id_read_at_idx`(`recipient_user_id`, `read_at`),
  INDEX `collaboration_notifications_recipient_user_id_created_at_idx`(`recipient_user_id`, `created_at`),
  INDEX `collaboration_notifications_class_id_idx`(`class_id`),
  INDEX `collaboration_notifications_module_record_id_idx`(`module`, `record_id`),
  CONSTRAINT `collaboration_notifications_recipient_user_id_fkey` FOREIGN KEY (`recipient_user_id`)
    REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `collaboration_notifications_sender_user_id_fkey` FOREIGN KEY (`sender_user_id`)
    REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `collaboration_notifications_class_id_fkey` FOREIGN KEY (`class_id`)
    REFERENCES `classes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `collaboration_notifications_student_id_fkey` FOREIGN KEY (`student_id`)
    REFERENCES `students`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
