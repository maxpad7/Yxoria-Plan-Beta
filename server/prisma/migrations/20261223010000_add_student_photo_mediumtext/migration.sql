-- YP-97A : évolution du stockage des photos d'élèves.
-- La colonne students.photo_url était un TEXT (65 535 octets max) alors que
-- les data-URL Base64 des photos peuvent dépasser cette limite : MySQL
-- tronquait silencieusement les photos trop lourdes, produisant des images
-- cassées dans tous les modules (YP-97).
-- Passage en MEDIUMTEXT (16 777 215 octets). Opération non destructive :
-- aucune valeur existante n'est modifiée. À noter : une photo DÉJÀ tronquée
-- reste tronquée — cette migration ne répare pas les données passées, elle
-- empêche uniquement que cela se reproduise.

ALTER TABLE `students` MODIFY COLUMN `photo_url` MEDIUMTEXT NOT NULL DEFAULT '';
