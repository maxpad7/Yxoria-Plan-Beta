# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app at yxoriaplan.maxpad.ch (Infomaniak); beta-testers in production, behavior must stay stable. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Passations, Replacement Assistant, Carnet, tableau de bord à widgets.
- Carnet: notes rapides (`carnet_notes`) + résumés de journée (`day_summaries`); YP-88C made both collaborative via nullable `class_id` (NULL = personal).
- Replacement Assistant: read-only synthetic aggregation (no AI). PDF Élève via `DOSSIER_EXPORT_SECTIONS`; PDF Carnet 100 % client-side.
- YP-90A: global notification center (design validated → YP-90B in this release). Bell in header, types Information/Mise à jour/Important, pinned "Yxoria Academy" block, per-user read state, admin CRUD.
- YP-89B (Entretiens): sharing via class-level read/write; team-of-class (specialists) access unchanged by email; guests see Entretiens with or without action buttons per share level.
- YP-91 (done): dashboard widgets **Liens** ({id, nom, couleur 8-palette, url}, multi-instance, `noopener noreferrer`, http/https only) and **Matériel** ({id, texte, commandé}, checkbox, unordered first, ordered struck/grayed). Zero server/DB changes.

## Brand personality & voice

- Communication in French.
- Concise, structured deliverables: announce strategy before coding; after, modified-files list + test procedure + build status. Read-only audits answered briefly, no code changes.
- User missions are prescriptive and scope-locked; expects surgical, purely additive changes.

## Visual design & UX direction

- Dashboard widgets: per-instance `config` persisted in user dashboard preferences (same mechanism as Bloc-notes); registry in `dashboard-widgets.tsx`, types in `lib/api.ts`, single-instance restriction in `DashboardPage.tsx` add-widget window.
- Liens widget: colored link cards (8-palette), inline error for invalid URLs. Matériel: quick-add field (Entrée), checkbox, edit via double-clic/crayon, poubelle to delete.
- Carnet: two columns (Résumés left, Notes right), class badges `[5H-A]` / `[👥 5H-A]`, cumulable filter bar.
- "À retenir aujourd'hui": amber-bordered panel top of ReplacementAssistantPage, Lucide icons.
- PDF conventions: Yxoria header, shared footer (`pdf-footer.ts`), section cards; empty = italic gray "Aucune … enregistrée."; `page-break-inside: avoid`.
- YP-90B: dropdown panel like theme selector; type badges blue/green/red; blue dot unread; admin = "Notifications" tab in Paramètres (Bell icon, `isAdmin` guard); `NotificationCenter.tsx` in `AppLayout.tsx` between Menu and Déconnexion.
- `btn-outline` doesn't exist — use `btn-secondary`.

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist`; `@/` alias → `src/`.
- API base via `VITE_API_URL`, prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, can mask schema mismatches).
- Ticketing codes: YP-02, YP-66, YP-75b, YP-77, YP-78, YP-78A, YP-83A/B, YP-84A/B, YP-85A/B, YP-86A–J, YP-88A–C, YP-89A/B, YP-90A/B, YP-91.
- **Sharing rules (validated)**: read = `getVisibleClassIds(...)` (`server/src/lib/share-helpers.ts`); write = `canManageClassRecord`; alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs.
- **Release audit YP-88C/89B/90B/91 (delivered, no changes)**: only two DB migrations touch the DB — `20261209000000_add_carnet_class_id` and `20261210000000_add_notification_center` (notifications, notification_reads, app_settings + seed `academy_url`). Deployment checklist: SQL via phpMyAdmin first (Carnet bloc only if not already run — check `SHOW COLUMNS FROM carnet_notes;`), then `_prisma_migrations` accounting INSERTs (INSERT IGNORE, empty checksum), then server redeploy, then functional tests.
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable.
- YP-91: widget data lives in per-instance `config` in user dashboard preferences; modified only `dashboard-widgets.tsx`, `lib/api.ts`, `DashboardPage.tsx` (multi-instance allowance for Liens only).
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only.

## Open questions & assumptions

- **Release deployment pending**: user must confirm whether YP-88C SQL was already run (`SHOW COLUMNS FROM carnet_notes;`) — sole uncertain pre-release state. Post-SQL checks: columns/indexes, `_prisma_migrations` rows, `academy_url` seeded.
- YP-90B: alias read-state untraceable (recommended: bell without persistent counter, alias sees notifications but no counter); manual-only incident notifications in V1; ~20 latest shown; edits don't re-notify.
- YP-89B: user must validate merging sharing + `class_team_members`; write-guest deletion rights pending.
- YP-86H corrective fix (remove row-level year filter in several GETs) pending user decision.
- Unresolved: why production contains class-less evaluations if schema forbids them; confirm active-year values on both test accounts.
- Unverified whether other pages filter by user client-side (full audit pending).
- Restoration 500 (`$transaction` missing) fix optional but recommended.
- YP-91: real click-through tests in preview pending (only code-level verification done); build green.
- Reported browser error "useAuth must be used within AuthProvider" on files not modified — verify if real issue before/at deploy.