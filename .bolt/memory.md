# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app deployed at yxoriaplan.maxpad.ch on Infomaniak; beta-testers in production, behavior must stay stable across deploys. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Passations, Replacement Assistant, Carnet.
- Carnet: notes rapides (`carnet_notes`) and résumés de journée (`day_summaries`), client-side in `CarnetPage.tsx`. Since YP-88C both collaborative: `class_id` nullable (NULL = personal, set = class-linked).
- "Assistant de remplacement": read-only synthetic view aggregating existing data (no AI). "PDF Élève" export driven by `DOSSIER_EXPORT_SECTIONS`; "PDF Carnet" (YP-85B) single PDF, selection-based, 100 % client-side.

## Brand personality & voice

- Communication in French.
- Concise, structured deliverables: announce files + strategy before coding; after, deliver modified-files list + test procedure.
- User issues highly prescriptive, analysis-first missions with strict scope constraints ("Aucune autre modification"); expects surgical, purely additive changes. Read-only audits answered briefly, no code changes.

## Visual design & UX direction

- Carnet: two columns (Résumés left, Notes right), single search bar, per-column empty states. YP-85B selection mode: "Sélectionner"/"Terminer" toggle, checkbox cards, blue border+ring, "Exporter PDF" with counter.
- YP-88C: "Note de classe" button in header; class selector in day-summary form; shared classes marked 👥, read-only grayed; class badge `[5H-A]` / `[👥 5H-A]` on class items; cumulable filter bar (Classe, Type, dates, Auteur) + Réinitialiser.
- "À retenir aujourd'hui": amber-bordered panel top of ReplacementAssistantPage, Lucide icons, ≥1 item.
- PDF conventions: Yxoria header, shared footer (`pdf-footer.ts`), section cards like entretiens; empty = italic gray "Aucune … enregistrée."; `page-break-inside: avoid`; Carnet PDF respects active filters.
- Absences: période (Journée complète/Matin/Après-midi + heures), motif closed list, newest-first.
- `btn-outline` doesn't exist — use `btn-secondary`.

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist`; `@/` alias → `src/`; routes in `server/src/routes/`.
- API base via `VITE_API_URL`, prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, can mask schema mismatches).
- Ticketing codes: YP-02, YP-66, YP-75b, YP-77, YP-78, YP-78A, YP-83A/B, YP-84A/B, YP-85A/B, YP-86A–J, YP-88A–C, YP-89A.
- **Sharing rules (validated)**: read = visible class via `getVisibleClassIds(userId, schoolYearId, aliasAccess)` (`server/src/lib/share-helpers.ts`, alias mask); write = `canManageClassRecord` (owner OR write share), alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs (caused YP-86H prod failures).
- Entretiens and Carnet personal items (`user_id` strict) historically outside sharing system; YP-88C brought Carnet into sharing (class_id). **YP-89A audit**: Entretiens are the last non-shared module — they use a structurally different mechanism: `class_team_members` matched by **email** (`interview-access.ts`, `accessForInterview`: Titulaires 1/2/3 = full, spécialistes = comment, non-membres = none). No `shares`/`share_classes`/`canManageClassRecord` used. Frontend (`InterviewPage.tsx`) is a flag executor (`can_edit`/`can_comment` from server).
- Recommended Entretiens fix (YP-89A, awaiting validation): merge mechanisms — GET adds channel via `getVisibleClassIds(userId, undefined, aliasAccess)`; write grants `full` if `canManageClassRecord` write; `accessForInterview` → full if write-share, comment if read-share; keep email-based team access for specialists (logopédiste, psychologue). No frontend change needed. Open design question: does a write-guest become de-facto titulaire (can delete titulaire's entretiens)? Strict alignment recommended = yes.
- **YP-88C manual SQL execution in phpMyAdmin (chosen path)**: validated/corrected SQL delivered — add `class_id INTEGER NULL` + index + FK (`ON DELETE SET NULL ON UPDATE CASCADE`) on both tables; on `day_summaries` replace unique key with `day_summaries_user_id_summary_date_class_id_key`. After execution: record migration in `_prisma_migrations` (`20261209000000_add_carnet_class_id`) or future `migrate deploy` fails.
- Personal-summary uniqueness enforced applicatively in `day-summaries.ts` (409 on create/date change); Prisma schema aligned (`class_id Int?`, `@@unique([user_id, summary_date, class_id])`).
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable, unlike Devoirs/Observations/Suivis/Absences.
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only.

## Open questions & assumptions

- **YP-89A**: user must validate the merge principle (sharing + class_team_members) before implementation mission YP-89B; decision pending on write-guest deletion rights.
- Post-SQL validation pending: user must run corrected SQL in phpMyAdmin, verify columns/indexes, then redeploy server and two-account cross-tests (owner A / guest B read then write).
- **Migration bookkeeping pending**: after manual SQL run, the `_prisma_migrations` INSERT must be executed — not yet confirmed done.
- YP-86H corrective fix (remove row-level year filter in observations/tracking/absences/evaluations GETs) still pending user decision.
- Unresolved: why production contains class-less evaluations if schema forbids them; confirm active-year values on both test accounts.
- Unverified whether other pages filter by user client-side (full audit pending).
- Restoration 500 (`$transaction` missing) fix optional but recommended.