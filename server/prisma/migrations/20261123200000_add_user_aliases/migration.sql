-- YP-37 Phase 1 : concept de compte Alias.
-- Un Alias est un identifiant/mot de passe secondaire rattaché au compte principal (owner_user_id).
-- Il ne crée aucune donnée propre : à la connexion, le serveur émet un jeton au nom du propriétaire,
-- l'Alias a donc exactement les mêmes droits que le compte propriétaire.
-- Table additive : aucune table ni donnée existante n'est modifiée.
CREATE TABLE `user_aliases` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(255) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `owner_user_id` INTEGER NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_aliases_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `user_aliases` ADD CONSTRAINT `user_aliases_owner_user_id_fkey` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
