-- Table des commentaires d'intervenants sur les entretiens (YP-36 Phase 4)
CREATE TABLE IF NOT EXISTS "interview_comments" (
    "id" SERIAL PRIMARY KEY,
    "interview_id" INTEGER NOT NULL REFERENCES "interviews"("id") ON DELETE CASCADE,
    "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "author" VARCHAR(150) NOT NULL DEFAULT '',
    "role" VARCHAR(60) NOT NULL DEFAULT '',
    "comment_date" VARCHAR(20) NOT NULL DEFAULT '',
    "comment_time" VARCHAR(10) NOT NULL DEFAULT '',
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "interview_comments_interview_id_idx" ON "interview_comments"("interview_id");
CREATE INDEX IF NOT EXISTS "interview_comments_user_id_idx" ON "interview_comments"("user_id");
