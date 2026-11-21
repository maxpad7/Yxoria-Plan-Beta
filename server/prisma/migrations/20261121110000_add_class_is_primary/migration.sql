-- Ajouter la notion de classe principale (étoile), sur le modèle de l'année scolaire principale.
-- Une seule classe principale par utilisateur : la propagation est gérée par la route serveur.
ALTER TABLE `classes` ADD COLUMN `is_primary` BOOLEAN NOT NULL DEFAULT FALSE;
