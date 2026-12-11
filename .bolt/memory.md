# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app at yxoriaplan.maxpad.ch (Infomaniak); beta-testers in production, behavior must stay stable. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Comportement, Passations, Replacement Assistant, Carnet, tableau de bord à widgets, notification center.
- Carnet: notes rapides (`carnet_notes`) + résumés de journée (`day_summaries`); YP-88C made both collaborative via nullable `class_id` (NULL = personal).
- Replacement Assistant: read-only synthetic aggregation (no AI). PDF Élève via `DOSSIER_EXPORT_SECTIONS`; PDF Carnet 100 % client-side.
- YP-90B: global notification center (bell in header, types Information/Mise à jour/Important, admin CRUD via Paramètres). Tables: `notifications`, `notification_reads`, `app_settings` (seed `academy_url`).
- YP-92B (delivered, build vert): module Comportement end-to-end — tab in fiche élève; bilans (date, type obligatoire, contenu, auteur, `important_for_replacement`); PDF individual/sélection/filtré; passation export + réimport; replacement integrations.

## Brand personality & voice

- Communication in French. Concise, structured deliverables: strategy before coding; after, modified-files list + test procedure + build status. Read-only audits answered briefly, no code changes.
- Missions prescriptive and scope-locked; surgical, purely additive changes expected. User validates design decisions before implementation missions.

## Visual design & UX direction

- Dashboard widgets: per-instance `config` in user dashboard preferences; registry in `dashboard-widgets.tsx`.
- Carnet: two columns, class badges `[5H-A]` / `[👥 5H-A]`, cumulable filter bar with Réinitialiser.
- Selection mode convention (Carnet, Comportement): "Sélectionner / Terminer / Imprimer la sélection", checkboxes, blue border + ring, counter on print button.
- Type badges colorés (Comportement): 🟢 Positif / 🟡 À surveiller / 🔴 Incident / 🔵 Information; `BEHAVIOR_TYPES` in `api.ts`.
- PDF conventions: Yxoria header, shared footer (`pdf-footer.ts`), section cards, `page-break-inside: avoid`, empty = italic gray "Aucune … enregistrée."
- Notification center: dropdown panel like theme selector; type badges blue/green/red; blue dot unread.
- `btn-outline` doesn't exist — use `btn-secondary`. Keep tab components in own files (`StudentBehaviorTab.tsx`); `StudentsPage.tsx` >2 200 lines.

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) + Express backend serving `client/dist`; `@/` alias → `src/`. API base via `VITE_API_URL`, prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, can mask schema mismatches).
- Ticketing codes: YP-02 … YP-92B.
- **Sharing rules**: read = `getVisibleClassIds(...)` (`server/src/lib/share-helpers.ts`); write = `canManageClassRecord`; alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs.
- Deployment procedure: SQL via phpMyAdmin → `_prisma_migrations` INSERTs (INSERT IGNORE, empty checksum) → server redeploy → functional tests. Migrations: `20261209000000_add_carnet_class_id`, `20261210000000_add_notification_center`, `20261211000000_add_behavior_reports` (SQL: `docs/sql-yp-92b-behavior-reports.sql`).
- **Lesson SQL phpMyAdmin (bug #1075, YP-90B)**: MySQL/MariaDB Infomaniak exige `PRIMARY KEY (id)` explicite avec la colonne `AUTO_INCREMENT` (un `INDEX` secondaire ne suffit pas). SQL corrigé pour `notifications`, `notification_reads`, `app_settings`. Ordre: notifications → notification_reads → app_settings. Même défaut dans la migration Prisma `20261210000000` et dans `docs/sql-yp-92b-behavior-reports.sql` (`behavior_reports`).
- **Lesson Prisma (YP-90B fix, schema-only)**: toute relation nommée (ex. `@relation("NotificationAuthor")`) doit porter le même nom des deux côtés. Côté `Notification.author` était nommé, côté `User.notifications` anonyme → erreurs miroir "missing opposite relation field". Correctif: `notifications Notification[] @relation("NotificationAuthor")` dans `User`. `@relation` est une annotation pure: aucune migration requise. Scope strict exigé: uniquement `schema.prisma`.
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable; Observations/Suivis/BehaviorReport nullable.
- Passation convention (ref: `capability_reports`): export → réimport as active records (new owner/class) + copy into year archive; defensive `?? []` reads. Validated for behavior_reports.
- Archiving: `StudentArchive.data` JSON additive keys (`behavior_reports` added); missing key → empty list.
- YP-92B impl: table `behavior_reports` (nullable class_id/school_year_id, `type`, author denormalized, `important_for_replacement` BOOL); route `/api/behavior-reports` modeled on `student-capabilities.ts`; `MemoryBehaviorReportModel`; replacement integrations in `ReplacementAssistantPage.tsx` (±7 jours) and `PrepareReplacementPage.tsx`.
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only; migrations additive only; no touching other modules except strict integration points.

## Open questions & assumptions

- **Déploiement YP-90B**: bloqueur Prisma résolu (correction relation `"NotificationAuthor"`); à relancer. SQL notifications à rejouer sur Infomaniak avec correctif #1075 dans l'ordre notifications → notification_reads → app_settings. Correctifs en attente: SQL `behavior_reports` (YP-92B, lacune PK) et migration Prisma `20261210000000` (correction de fichier hors périmètre, en attente de validation utilisateur).
- À vérifier en déploiement: YP-88C SQL exécuté (`SHOW COLUMNS FROM carnet_notes;`); lignes `_prisma_migrations`; `academy_url` seedé; tests fonctionnels à deux comptes (A propriétaire, B invité lecture puis écriture).
- YP-90B: alias read-state untraceable (bell sans compteur persistant); notifications d'incident manuelles en V1; ~20 dernières affichées; les éditions ne re-notifient pas.
- YP-89B: validation user requise pour fusion partage + `class_team_members`; droits de suppression invité en écriture en attente.
- YP-86H corrective fix pending user decision.
- Unresolved: pourquoi la production contient des évaluations sans classe si le schéma l'interdit; confirmer active-year sur les deux comptes de test.
- Restoration 500 (`$transaction` manquant) fix optionnel mais recommandé.
- Erreur navigateur rapportée "useAuth must be used within AuthProvider" sur fichiers non modifiés — vérifier si réelle avant/au déploiement.