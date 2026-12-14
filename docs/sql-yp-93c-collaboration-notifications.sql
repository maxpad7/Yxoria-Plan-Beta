-- YP-93C : notifications collaboratives ciblées.
--
-- À exécuter dans phpMyAdmin (Infomaniak), une seule fois.
-- Opération 100 % additive : aucune table existante n'est modifiée,
-- aucune perte de données possible.
--
-- Conforme MySQL/MariaDB Infomaniak (leçon YP-90B, bug #1075) :
-- PRIMARY KEY (id) explicite déclaré avec la colonne AUTO_INCREMENT.

CREATE TABLE IF NOT EXISTS `collaboration_notifications` (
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

-- ─────────────────────────────────────────────────────────────────────
-- Vérifications après exécution (les 4 requêtes doivent refléter la
-- structure ci-dessus, notamment PRIMARY sur id, l'index UNIQUE
-- collab_notifications_intent_unique et 4 index secondaires) :

-- SHOW COLUMNS FROM collaboration_notifications;
-- SHOW INDEX FROM collaboration_notifications;

-- ─────────────────────────────────────────────────────────────────────
-- ENREGISTREMENT DANS _prisma_migrations (procédure manuelle, leçon YP-88C)
--
-- Si vous gérez le schéma exclusivement via phpMyAdmin (migrate deploy
-- n'est pas exécuté sur Infomaniak), enregistrez la migration pour que
-- Prisma considère la base à jour. Utilisez la commande suivante :
--
-- INSERT IGNORE INTO `_prisma_migrations`
--   (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `applied_steps_count`, `started_at`)
-- VALUES
--   (UUID(), '', NOW(3), '20261214000000_add_collaboration_notifications', NULL, 1, NOW(3));
--
-- À PROPOS DU CHECKSUM VIDE :
-- Prisma stocke normalement le sha256 du fichier migration.sql. Un checksum
-- vide signifie : « migration appliquée manuellement, contenu non vérifié ».
-- Conséquences acceptées :
--   1. `prisma migrate deploy` ne re-exécutera PAS cette migration
--      (migration_name présent => considérée appliquée). C'est le but.
--   2. `prisma migrate diff` / `migrate dev` peuvent signaler un écart de
--      checksum (avertissement, non bloquant en déploiement).
--   3. Si un jour `migrate dev` est utilisé en local, Prisma proposera
--      éventuellement de « réparer » via `migrate resolve --applied`.
-- C'est la même convention que pour les migrations YP-88C, YP-90B et YP-92B
-- déjà déployées en production.
--
-- ALTERNATIVE STRICTE (si vous préférez un checksum exact) :
-- calculez le sha256 du fichier migration.sql et remplacez '' par cette
-- valeur hexadécimale :
--   sha256sum server/prisma/migrations/20261214000000_add_collaboration_notifications/migration.sql
--
-- Vérification finale :
-- SELECT migration_name FROM `_prisma_migrations` ORDER BY started_at DESC;
