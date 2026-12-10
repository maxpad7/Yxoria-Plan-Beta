# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app at yxoriaplan.maxpad.ch (Infomaniak); beta-testers in production, behavior must stay stable. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Passations, Replacement Assistant, Carnet.
- Carnet: notes rapides (`carnet_notes`) + résumés de journée (`day_summaries`); YP-88C made both collaborative via nullable `class_id` (NULL = personal, set = class-linked).
- Replacement Assistant: read-only synthetic aggregation (no AI). PDF Élève export driven by `DOSSIER_EXPORT_SECTIONS`; PDF Carnet (YP-85B) single PDF, 100 % client-side.
- **YP-90A (analyse only, no code)**: global notification center — admin-created notifications visible to all users; bell icon in header between Menu and Déconnexion with unread counter; permanent pinned "Yxoria Academy" block linking to a configurable URL; types Information/Mise à jour/Important; per-user read state; admin CRUD + pin + publish. Deliverable was a full design doc (3 tables, API, UI, risks) awaiting validation before YP-90B implementation.

## Brand personality & voice

- Communication in French.
- Concise, structured deliverables: announce files + strategy before coding; after, modified-files list + test procedure.
- User issues highly prescriptive, analysis-first missions with strict scope constraints ("Aucune autre modification"); expects surgical, purely additive changes. Read-only audits answered briefly, no code changes.

## Visual design & UX direction

- Carnet: two columns (Résumés left, Notes right), single search bar, per-column empty states. Selection mode: "Sélectionner"/"Terminer" toggle, checkbox cards, blue border+ring, "Exporter PDF" with counter.
- YP-88C: "Note de classe" button in header; class selector in day-summary form; shared classes 👥 grayed read-only; class badges `[5H-A]` / `[👥 5H-A]`; cumulable filter bar + Réinitialiser.
- "À retenir aujourd'hui": amber-bordered panel top of ReplacementAssistantPage, Lucide icons.
- PDF conventions: Yxoria header, shared footer (`pdf-footer.ts`), section cards; empty = italic gray "Aucune … enregistrée."; `page-break-inside: avoid`.
- Absences: période (Journée complète/Matin/Après-midi + heures), motif closed list, newest-first.
- `btn-outline` doesn't exist — use `btn-secondary`.
- YP-90A design (proposed): dropdown panel like existing theme selector; type badges blue/green/red with Lucide icons; blue dot for unread; "Tout marquer comme lu"; empty state "Aucune notification"; admin = "Notifications" tab in Paramètres (Bell icon, `isAdmin` guard like Sauvegardes/Alias tabs) with Academy URL card on top.

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist`; `@/` alias → `src/`; routes in `server/src/routes/`.
- API base via `VITE_API_URL`, prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, can mask schema mismatches).
- Ticketing codes: YP-02, YP-66, YP-75b, YP-77, YP-78, YP-78A, YP-83A/B, YP-84A/B, YP-85A/B, YP-86A–J, YP-88A–C, YP-89A, YP-90A.
- **Sharing rules (validated)**: read = `getVisibleClassIds(userId, schoolYearId, aliasAccess)` (`server/src/lib/share-helpers.ts`, alias mask); write = `canManageClassRecord` (owner OR write share), alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs.
- Entretiens: last non-shared module — `class_team_members` matched by email (`interview-access.ts`, `accessForInterview`: Titulaires = full, spécialistes = comment). YP-89A recommended fix (merge with sharing system, keep email access for specialists) awaiting validation.
- **YP-88C manual SQL in phpMyAdmin (chosen path)**: `class_id INTEGER NULL` + index + FK (ON DELETE SET NULL) on both Carnet tables; unique key replaced by `day_summaries_user_id_summary_date_class_id_key`; record migration in `_prisma_migrations` (`20261209000000_add_carnet_class_id`) or future `migrate deploy` fails.
- Personal-summary uniqueness enforced applicatively (409 in `day-summaries.ts`); Prisma schema aligned.
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable.
- **YP-90A proposed architecture (not yet implemented)**: 3 additive tables — `notifications` (title, message, type info/update/important, link NULL, is_pinned, is_published, author_user_id FK SET NULL, index (is_published, is_pinned, created_at)); `notification_reads` (notification_id, user_id, read_at, unique pair, ON DELETE CASCADE); `app_settings` key/value (seed `academy_url`), URL fetched from server, never hardcoded. API route `notifications.ts` with admin guard from `roles.ts`; GET published-only with per-user `read` flag, pinned-first ordering; no sharing system, no school_year filter (YP-86J lesson). Frontend: `NotificationCenter.tsx` panel inserted in `AppLayout.tsx` between Menu and Déconnexion; edited notifications stay "read" (no re-notify).
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only.

## Open questions & assumptions

- **YP-90A**: design awaiting user validation before YP-90B implementation. Open: aliases are not in `users` — read state untraceable for them (recommended: bell without persistent counter) vs. email-based tracking; incident notifications manual-only in V1; show ~20 latest, pagination later.
- **YP-89A**: user must validate the merge principle (sharing + class_team_members); pending decision on write-guest deletion rights.
- Post-SQL validation pending: phpMyAdmin SQL run, redeploy, two-account cross-tests; `_prisma_migrations` INSERT not confirmed done.
- YP-86H corrective fix (remove row-level year filter in observations/tracking/absences/evaluations GETs) pending user decision.
- Unresolved: why production contains class-less evaluations if schema forbids them; confirm active-year values on both test accounts.
- Unverified whether other pages filter by user client-side (full audit pending).
- Restoration 500 (`$transaction` missing) fix optional but recommended.