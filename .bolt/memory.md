# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app at yxoriaplan.maxpad.ch (Infomaniak); beta-testers in production, behavior must stay stable. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Comportement, Passations, Replacement Assistant, Carnet, tableau de bord à widgets, notification center.
- Carnet: notes rapides (`carnet_notes`) + résumés de journée (`day_summaries`); YP-88C made both collaborative via nullable `class_id` (NULL = personal).
- Replacement Assistant: read-only synthetic aggregation (no AI). PDF Élève via `DOSSIER_EXPORT_SECTIONS`; PDF Carnet 100 % client-side.
- YP-90B: global notification center (bell in header, types Information/Mise à jour/Important, admin CRUD via Paramètres).
- **YP-92B (delivered, build vert)**: module Comportement end-to-end — new tab in fiche élève between Capacités transversales and Archives (Archives stays last). Bilans with date, mandatory type (badge), contenu, auteur auto, `important_for_replacement` flag; cards newest-first; cumulable filters (texte, date début/fin, type); selection mode like Carnet; PDF individual/sélection/tous filtrés; passation export + réimport actif validated; archive rubric; replacement integrations.

## Brand personality & voice

- Communication in French.
- Concise, structured deliverables: announce strategy before coding; after, modified-files list + test procedure + build status. Read-only audits answered briefly, no code changes.
- User missions are prescriptive and scope-locked; expects surgical, purely additive changes. User explicitly validates design decisions before implementation missions (e.g. YP-92A → YP-92B).

## Visual design & UX direction

- Dashboard widgets: per-instance `config` persisted in user dashboard preferences; registry in `dashboard-widgets.tsx`.
- Carnet: two columns, class badges `[5H-A]` / `[👥 5H-A]`, cumulable filter bar with Réinitialiser.
- Selection mode convention (Carnet, Comportement): "Sélectionner / Terminer / Imprimer la sélection", checkboxes on cards, blue border + ring, counter on print button.
- Type badges colorés convention (Comportement): 🟢 Positif / 🟡 À surveiller / 🔴 Incident / 🔵 Information; `BEHAVIOR_TYPES` + styles in `api.ts`.
- PDF conventions: Yxoria header, shared footer (`pdf-footer.ts`), section cards, `page-break-inside: avoid`, empty = italic gray "Aucune … enregistrée."
- Notification center: dropdown panel like theme selector; type badges blue/green/red; blue dot unread.
- `btn-outline` doesn't exist — use `btn-secondary`.
- Keep tab components in own files (`StudentBehaviorTab.tsx`); `StudentsPage.tsx` already >2 200 lines.

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist`; `@/` alias → `src/`.
- API base via `VITE_API_URL`, prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, can mask schema mismatches).
- Ticketing codes: YP-02 … YP-92A/B (latest full list in prior releases).
- **Sharing rules (validated)**: read = `getVisibleClassIds(...)` (`server/src/lib/share-helpers.ts`); write = `canManageClassRecord`; alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs.
- Deployment procedure (YP-88C/89B/90B/91/92B): SQL via phpMyAdmin → `_prisma_migrations` INSERTs (INSERT IGNORE, empty checksum) → server redeploy → functional tests. Migrations to date: `20261209000000_add_carnet_class_id`, `20261210000000_add_notification_center`, `20261211000000_add_behavior_reports` (SQL: `docs/sql-yp-92b-behavior-reports.sql`).
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable; Observations/Suivis/BehaviorReport nullable.
- Passation convention (ref: `capability_reports`): export → réimport as active records (new owner/class) **+** copy into year archive; defensive `?? []` reads for older export files. Validated for behavior_reports.
- Archiving convention: `StudentArchive.data` JSON gains additive keys (`behavior_reports` added); missing key → empty list, no error.
- YP-92B implementation: table `behavior_reports` (nullable class_id/school_year_id, `type` field added to validated YP-92A design, author denormalized, `important_for_replacement` BOOL); route `/api/behavior-reports` modeled on `student-capabilities.ts`; memory model `MemoryBehaviorReportModel`; archives rubric + `printRubric`; replacement integrations in `ReplacementAssistantPage.tsx` (±7 jours, contrôle classe) and `PrepareReplacementPage.tsx`.
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only; migrations additive only; no touching other modules except strict passation/archives/remplaçant integration points.

## Open questions & assumptions

- **Deployment pending**: YP-92B SQL (`docs/sql-yp-92b-behavior-reports.sql`) not yet run in phpMyAdmin; also confirm YP-88C SQL was run (`SHOW COLUMNS FROM carnet_notes;`) — sole uncertain pre-release state. Post-SQL checks: `_prisma_migrations` rows, `academy_url` seeded; functional tests to run at deploy with two accounts (A propriétaire, B invité lecture puis écriture).
- YP-90B: alias read-state untraceable (bell without persistent counter); manual-only incident notifications in V1; ~20 latest shown; edits don't re-notify.
- YP-89B: user must validate merging sharing + `class_team_members`; write-guest deletion rights pending.
- YP-86H corrective fix pending user decision.
- Unresolved: why production contains class-less evaluations if schema forbids them; confirm active-year values on both test accounts.
- Restoration 500 (`$transaction` missing) fix optional but recommended.
- Reported browser error "useAuth must be used within AuthProvider" on files not modified — verify if real issue before/at deploy.