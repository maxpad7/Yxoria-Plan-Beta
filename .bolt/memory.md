# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app at yxoriaplan.maxpad.ch (Infomaniak); beta-testers in production, behavior must stay stable. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Passations, Replacement Assistant, Carnet, tableau de bord à widgets, notification center.
- Carnet: notes rapides (`carnet_notes`) + résumés de journée (`day_summaries`); YP-88C made both collaborative via nullable `class_id` (NULL = personal).
- Replacement Assistant: read-only synthetic aggregation (no AI). PDF Élève via `DOSSIER_EXPORT_SECTIONS`; PDF Carnet 100 % client-side.
- YP-90B: global notification center delivered — bell in header, types Information/Mise à jour/Important, admin CRUD via Paramètres.
- YP-91: dashboard widgets Liens and Matériel delivered, zero server/DB changes.
- **YP-92A (done, analyse only)**: module Comportement — bilans comportementaux datés par élève, new tab in fiche élève placed between Capacités transversales and Archives (Archives must stay last). Design delivered, no code.

## Brand personality & voice

- Communication in French.
- Concise, structured deliverables: announce strategy before coding; after, modified-files list + test procedure + build status. Read-only audits answered briefly, no code changes.
- User missions are prescriptive and scope-locked; expects surgical, purely additive changes.

## Visual design & UX direction

- Dashboard widgets: per-instance `config` persisted in user dashboard preferences; registry in `dashboard-widgets.tsx`.
- Carnet: two columns, class badges `[5H-A]` / `[👥 5H-A]`, cumulable filter bar.
- Selection mode convention (Carnet, YP-85B): "Sélectionner / Terminer / Imprimer la sélection", checkboxes on cards, blue border + ring, counter on print button.
- PDF conventions: Yxoria header, shared footer (`pdf-footer.ts`), section cards, `page-break-inside: avoid`, empty = italic gray "Aucune … enregistrée."
- Notification center: dropdown panel like theme selector; type badges blue/green/red; blue dot unread.
- `btn-outline` doesn't exist — use `btn-secondary`.
- YP-92A UI proposal: cards sorted newest-first, search (texte + date début + date fin), inline edit, badge "Important pour le remplaçant", new tab in its own component file (`StudentsPage.tsx` already >2 200 lines).

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist`; `@/` alias → `src/`.
- API base via `VITE_API_URL`, prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, can mask schema mismatches).
- Ticketing codes: YP-02, YP-66, YP-75b, YP-77, YP-78, YP-78A, YP-83A/B, YP-84A/B, YP-85A/B, YP-86A–J, YP-88A–C, YP-89A/B, YP-90A/B, YP-91, YP-92A.
- **Sharing rules (validated)**: read = `getVisibleClassIds(...)` (`server/src/lib/share-helpers.ts`); write = `canManageClassRecord`; alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs.
- Release audit YP-88C/89B/90B/91: DB migrations `20261209000000_add_carnet_class_id` and `20261210000000_add_notification_center`. Deployment order: SQL via phpMyAdmin → `_prisma_migrations` INSERTs (INSERT IGNORE, empty checksum) → server redeploy → functional tests.
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable; Observations/Suivis nullable.
- Passation convention (closest ref: `capability_reports`): export → réimport as active records (new owner/class) **+** copy into year archive; defensive `?? []` reads for older export files.
- Archiving convention: `StudentArchive.data` JSON gains additive keys; missing key → empty list, no error.
- **YP-92A proposed design (not implemented)**: table `behavior_reports` (user_id, student_id, class_id NULL, school_year_id NULL, report_date VARCHAR(20), content TEXT, author VARCHAR(150) denormalized, important_for_replacement BOOL, timestamps); single additive migration `20261211000000_add_behavior_reports`; routes on `/api/behavior-reports` (GET/POST/PUT/DELETE) mirroring student-capabilities/observations; new tab `'comportement'` in its own file `StudentBehaviorTab.tsx`; passation export/import + archive rubric "Comportement" with `printRubric` mechanism.
- Replacement integration recommendation: important-flagged bilans in Assistant "Informations critiques" (±7 jours, same class access) and in Préparation du remplaçant (read-only list).
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only; migrations additive only.

## Open questions & assumptions

- **YP-92A decisions pending user validation before YP-92B**: (1) réimport actif en passation (recommended, mirrors capability_reports) vs archives only; (2) replacement integration in Assistant + Préparation (both recommended).
- YP-92A: nullability of `class_id` chosen nullable (like Observations) — user to confirm; needed for conservation on class changes.
- **Release deployment pending**: confirm whether YP-88C SQL was already run (`SHOW COLUMNS FROM carnet_notes;`) — sole uncertain pre-release state. Post-SQL checks: `_prisma_migrations` rows, `academy_url` seeded.
- YP-90B: alias read-state untraceable (bell without persistent counter); manual-only incident notifications in V1; ~20 latest shown; edits don't re-notify.
- YP-89B: user must validate merging sharing + `class_team_members`; write-guest deletion rights pending.
- YP-86H corrective fix pending user decision.
- Unresolved: why production contains class-less evaluations if schema forbids them; confirm active-year values on both test accounts.
- Restoration 500 (`$transaction` missing) fix optional but recommended.
- Reported browser error "useAuth must be used within AuthProvider" on files not modified — verify if real issue before/at deploy.