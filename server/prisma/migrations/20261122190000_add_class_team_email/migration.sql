-- Colonne email sur les membres de l'équipe de classe (YP-36 Phase 6)
-- L'email relie un intervenant (AVS, logopédiste, etc.) à son compte utilisateur
-- pour le contrôle de visibilité des entretiens. Additive, aucune perte de données.
ALTER TABLE "class_team_members" ADD COLUMN IF NOT EXISTS "email" VARCHAR(255) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS "class_team_members_email_idx" ON "class_team_members"("email");
