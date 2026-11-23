-- Traçabilité des entrées de journal (YP-35 Phase 4)
-- Chaque entrée conserve la classe source (class_id) et l'enseignant ayant
-- partagé la classe (owner_user_id) ; user_id reste l'utilisateur qui crée/reçoit.
-- Colonnes nullable : les entrées existantes restent intactes (non renseignées).
ALTER TABLE `journals` ADD COLUMN `class_id` INTEGER NULL;
ALTER TABLE `journals` ADD COLUMN `owner_user_id` INTEGER NULL;

CREATE INDEX `journals_class_id_idx` ON `journals`(`class_id`);
CREATE INDEX `journals_owner_user_id_idx` ON `journals`(`owner_user_id`);
