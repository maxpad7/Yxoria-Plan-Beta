// YP-88C — Carnet collaboratif : rattachement facultatif des notes rapides et
// des résumés de journée à une classe.
//
// 1. Modifications
//    - carnet_notes : ajout de `class_id` INTEGER NULL (null = note personnelle),
//      index sur class_id, clé étrangère vers `classes` avec ON DELETE SET NULL
//      (la suppression d'une classe ne supprime jamais les notes : elles
//      redeviennent personnelles).
//    - day_summaries : ajout de `class_id` INTEGER NULL (null = résumé
//      personnel), remplacement de l'unicité (user_id, summary_date) par
//      (user_id, summary_date, class_id) pour autoriser un résumé par jour ET
//      par classe, index sur class_id, clé étrangère ON DELETE SET NULL.
//
// 2. Données existantes
//    - Aucune donnée n'est modifiée, supprimée ou renommée. Toutes les lignes
//      existantes reçoivent class_id = NULL et conservent leur comportement
//      actuel (éléments personnels).
//    - Après la migration, MySQL n'applique plus l'unicité entre les résumés
//      personnels d'un même jour (les valeurs NULL ne sont pas considérées
//      égales) : cette règle est contrôlée par la route day-summaries (vérif
//      applicative avant création / modification).

ALTER TABLE `carnet_notes` ADD COLUMN `class_id` INTEGER NULL;
ALTER TABLE `carnet_notes` ADD INDEX `carnet_notes_class_id_idx`(`class_id`);
ALTER TABLE `carnet_notes` ADD CONSTRAINT `carnet_notes_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `day_summaries` ADD COLUMN `class_id` INTEGER NULL;
ALTER TABLE `day_summaries` DROP INDEX `day_summaries_user_id_summary_date_key`;
ALTER TABLE `day_summaries` ADD UNIQUE INDEX `day_summaries_user_id_summary_date_class_id_key`(`user_id`, `summary_date`, `class_id`);
ALTER TABLE `day_summaries` ADD INDEX `day_summaries_class_id_idx`(`class_id`);
ALTER TABLE `day_summaries` ADD CONSTRAINT `day_summaries_class_id_fkey` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
