-- ============================================================
-- YP-97A — students.photo_url : TEXT → MEDIUMTEXT
-- À exécuter dans phpMyAdmin (Infomaniak), UNE SEULE FOIS.
-- Non destructif : aucune valeur modifiée, aucune photo perdue.
-- ============================================================

-- ------------------------------------------------------------
-- 1. VÉRIFICATIONS PRÉALABLES
-- ------------------------------------------------------------

-- Type actuel de la colonne (attendu : text, NOT NULL, default '')
SHOW COLUMNS FROM students LIKE 'photo_url';

-- Photos suspectes (troncature probable) : longueur = 65 535 exactement.
-- N'affiche que l'identifiant technique et la taille — jamais le contenu.
SELECT id, LENGTH(photo_url) AS taille_octets
FROM students
WHERE LENGTH(photo_url) >= 60000
ORDER BY id;

-- ------------------------------------------------------------
-- 2. MIGRATION
-- ------------------------------------------------------------

-- La définition reprend les attributs existants (NOT NULL, DEFAULT '')
-- afin de ne rien changer d'autre que le type.
ALTER TABLE students
  MODIFY COLUMN photo_url MEDIUMTEXT NOT NULL DEFAULT '';

-- ------------------------------------------------------------
-- 3. VÉRIFICATIONS APRÈS MIGRATION
-- ------------------------------------------------------------

-- Attendu : type = mediumtext, NOT NULL, default ''
SHOW COLUMNS FROM students LIKE 'photo_url';

-- Les longueurs doivent être IDENTIQUES à celles mesurées avant migration
-- (aucune donnée ne doit avoir changé) :
SELECT id, LENGTH(photo_url) AS taille_octets
FROM students
WHERE LENGTH(photo_url) >= 60000
ORDER BY id;

-- Les photos tronquées (65 535 avant migration) le restent : elles sont
-- cassées de façon irréversible. Procédure de réparation : ouvrir la fiche
-- de l'élève concerné dans Yxoria Plan, réimporter la photo originale via
-- « Modifier la photo » — la compression YP-97 produit une image valide,
-- enregistrée intégralement dans MEDIUMTEXT.
