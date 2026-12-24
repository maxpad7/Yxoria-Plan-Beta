-- ============================================================
-- YP-98C — Régularisation explicite des Alias historiques
-- À NE PAS EXÉCUTER AVEUGLÉMENT : document de procédure.
-- ============================================================

-- CONTEXTE (YP-98C §2)
-- Nouvelle règle serveur : un Alias normé (alias_kind renseigné :
-- 'permanent' ou 'temporary') SANS configuration de classes
-- (allowed_classes NULL) n'a accès à AUCUNE classe.
-- Les Alias HISTORIQUES (alias_kind NULL, créés avant la convention
-- des types) conservent la convention large : NULL = toutes les classes.
-- Leurs droits ne sont ni élargis ni supprimés par cette mission.

-- ------------------------------------------------------------
-- 1. IDENTIFIER les comptes concernés (lecture seule)
-- ------------------------------------------------------------
-- Alias historiques en convention large (aucun changement automatique) :
SELECT id, email, owner_user_id, alias_kind, allowed_classes, is_active
FROM user_aliases
WHERE alias_kind IS NULL AND allowed_classes IS NULL;

-- Alias normés aujourd'hui sans accès (nouvelle règle) — à vérifier
-- avec les propriétaires avant déploiement :
SELECT id, email, owner_user_id, alias_kind, allowed_classes, is_active
FROM user_aliases
WHERE alias_kind IS NOT NULL AND allowed_classes IS NULL;

-- ------------------------------------------------------------
-- 2. RÉGULARISER un Alias historique (au cas par cas, choix du titulaire)
-- ------------------------------------------------------------
-- Option A — donner l'accès à des classes précises (recommandé) :
-- UPDATE user_aliases
-- SET allowed_classes = JSON_ARRAY(<id_classe_1>, <id_classe_2>)
-- WHERE id = <alias_id>;

-- Option B — aligner un Alias historique sur la règle stricte
-- (aucune classe tant que le titulaire ne configure pas) :
-- UPDATE user_aliases
-- SET alias_kind = 'permanent'
-- WHERE id = <alias_id> AND allowed_classes IS NOT NULL;

-- Après régularisation, vérifier :
-- SELECT id, email, alias_kind, allowed_classes FROM user_aliases WHERE id = <alias_id>;
