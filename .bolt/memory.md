# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app at yxoriaplan.maxpad.ch (Infomaniak); beta-testers in production, behavior must stay stable. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Passations, Replacement Assistant, Carnet, tableau de bord à widgets.
- Carnet: notes rapides (`carnet_notes`) + résumés de journée (`day_summaries`); YP-88C made both collaborative via nullable `class_id` (NULL = personal).
- Replacement Assistant: read-only synthetic aggregation (no AI). PDF Élève via `DOSSIER_EXPORT_SECTIONS`; PDF Carnet 100 % client-side.
- YP-90A: global notification center (design doc delivered, awaiting validation for YP-90B). Bell in header, types Information/Mise à jour/Important, pinned "Yxoria Academy" block, per-user read state, admin CRUD.
- **YP-91 (done)**: two new dashboard widgets, additive only — **Liens** (raccourcis {id, nom, couleur sur palette de 8, url}, multi-instance autorisé, ouverture nouvel onglet `noopener noreferrer`, validation http/https only) and **Matériel** (liste {id, texte, commandé}, case à cocher, tri non commandés d'abord, commandés barrés/grisés).

## Brand personality & voice

- Communication in French.
- Concise, structured deliverables: announce strategy before coding; after, modified-files list + test procedure + build status.
- User missions are prescriptive and scope-locked ("Ne modifier aucun widget existant"); expects surgical, purely additive changes. Read-only audits answered briefly, no code changes.

## Visual design & UX direction

- Dashboard widgets: per-instance `config` persisted in user dashboard preferences (same mechanism as Bloc-notes); widget registry in `dashboard-widgets.tsx`, types in `lib/api.ts`, single-instance restriction lives in `DashboardPage.tsx` add-widget window.
- Liens widget: colored link cards (palette of 8), inline error for invalid URLs. Matériel: quick-add field (Entrée), checkbox, edit via double-clic/crayon, poubelle to delete.
- Carnet: two columns (Résumés left, Notes right), class badges `[5H-A]` / `[👥 5H-A]`, cumulable filter bar.
- "À retenir aujourd'hui": amber-bordered panel top of ReplacementAssistantPage, Lucide icons.
- PDF conventions: Yxoria header, shared footer (`pdf-footer.ts`), section cards; empty = italic gray "Aucune … enregistrée."; `page-break-inside: avoid`.
- YP-90A design (proposed): dropdown panel like theme selector; type badges blue/green/red; blue dot unread; admin = "Notifications" tab in Paramètres (Bell icon, `isAdmin` guard).
- `btn-outline` doesn't exist — use `btn-secondary`.

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist`; `@/` alias → `src/`.
- API base via `VITE_API_URL`, prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, can mask schema mismatches).
- Ticketing codes: YP-02, YP-66, YP-75b, YP-77, YP-78, YP-78A, YP-83A/B, YP-84A/B, YP-85A/B, YP-86A–J, YP-88A–C, YP-89A, YP-90A, YP-91.
- **Sharing rules (validated)**: read = `getVisibleClassIds(...)` (`server/src/lib/share-helpers.ts`); write = `canManageClassRecord`; alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs.
- **YP-88C SQL in phpMyAdmin (done)**: `class_id INTEGER NULL` + index + FK (ON DELETE SET NULL) on both Carnet tables; unique key replaced; migration `20261209000000_add_carnet_class_id` recorded in `_prisma_migrations`. Personal-summary uniqueness enforced applicatively (409 in `day-summaries.ts`).
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable.
- **YP-90A proposed architecture (not implemented)**: tables `notifications`, `notification_reads` (unique pair, CASCADE), `app_settings` key/value (`academy_url`); route `notifications.ts` with admin guard from `roles.ts`; no sharing system, no school_year filter. Frontend: `NotificationCenter.tsx` in `AppLayout.tsx` between Menu and Déconnexion; edits don't re-notify.
- **YP-91**: zero server/DB changes — widget data lives in per-instance `config` in user dashboard preferences. Modified: `dashboard-widgets.tsx` (widgets + registry), `lib/api.ts` (2 widget types), `DashboardPage.tsx` (multi-instance allowance for Liens only).
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only.

## Open questions & assumptions

- **YP-90A**: design awaiting validation before YP-90B. Open: alias read-state untraceable (recommended: bell without persistent counter); manual-only incident notifications in V1; ~20 latest shown.
- **YP-89A**: user must validate merging sharing + `class_team_members`; write-guest deletion rights pending.
- Post-SQL validation pending: `_prisma_migrations` INSERT not confirmed done; two-account cross-tests after redeploy.
- YP-86H corrective fix (remove row-level year filter in several GETs) pending user decision.
- Unresolved: why production contains class-less evaluations if schema forbids them; confirm active-year values on both test accounts.
- Unverified whether other pages filter by user client-side (full audit pending).
- Restoration 500 (`$transaction` missing) fix optional but recommended.
- YP-91: real click-through tests in preview pending (only code-level verification done); build green.