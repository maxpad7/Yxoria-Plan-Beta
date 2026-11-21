-- YP-04 : mémoriser l'année scolaire active au niveau du compte utilisateur.
-- Ajoute une colonne nullable dans la table existante user_preferences.
-- Aucune donnée existante n'est modifiée ou supprimée : les lignes actuelles
-- auront simplement active_school_year_id = NULL jusqu'à la prochaine sélection.

ALTER TABLE `user_preferences` ADD COLUMN `active_school_year_id` INTEGER NULL;
