-- YX-BACKUP-01 : sauvegarde utilisateur, phase 1 (interface).
-- Colonne additive NULL pour les préférences de sauvegarde ; aucune table existante modifiée.
ALTER TABLE `user_preferences` ADD COLUMN `backup_pref` JSON NULL;
