# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app at yxoriaplan.maxpad.ch (Infomaniak); beta-testers in production, behavior must stay stable. Production DB managed via phpMyAdmin (MySQL 8).
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Comportement, Passations, Replacement Assistant, Carnet, tableau de bord à widgets, notification center.
- Carnet: notes rapides (`carnet_notes`) + résumés de journée (`day_summaries`); collaborative via nullable `class_id` (NULL = personal).
- Replacement Assistant: read-only synthetic aggregation. PDF Élève via `DOSSIER_EXPORT_SECTIONS`; PDF Carnet client-side.
- YP-90B: global notification center (bell, types Information/Mise à jour/Important, admin CRUD). Tables: `notifications`, `notification_reads`, `app_settings` (seed `academy_url`).
- YP-92B: module Comportement (bilans avec `important_for_replacement`, PDF, passation, replacement integrations).
- YP-93C (livrée): infrastructure backend des notifications collaboratives — table séparée `collaboration_notifications` (une ligne par destinataire), route `/api/collaboration-notifications`; UI prévue en YP-93E/93F, fusion visuelle en YP-93D.

## Brand personality & voice

- Communication in French. Concise, structured deliverables: strategy before coding; after, modified-files list + test procedure + build status. Read-only audits answered briefly, no code changes.
- Missions prescriptive and scope-locked; surgical, purely additive changes. User validates design decisions before implementation.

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
- Ticketing codes: YP-02 … YP-93C.
- **Sharing rules**: read = `getVisibleClassIds(...)`; write = `canManageClassRecord`; alias checks on create and old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs.
- Deployment: SQL via phpMyAdmin → `_prisma_migrations` INSERTs (INSERT IGNORE, empty checksum; consequences documented) → server redeploy → functional tests. Migrations: `20261209000000_add_carnet_class_id`, `20261210000000_add_notification_center`, `20261211000000_add_behavior_reports`, `20261214000000_add_collaboration_notifications`.
- **Lesson SQL phpMyAdmin (bug #1075)**: MySQL/MariaDB Infomaniak exige `PRIMARY KEY (id)` explicite sur la colonne `AUTO_INCREMENT`. SQL dédiés dans `docs/` pour chaque mission.
- **Lesson Prisma**: toute relation nommée doit porter le même nom des deux côtés (`@relation` = annotation pure, pas de migration). Appliqué dans YP-93C (`CollabNotificationRecipient`/`Sender`).
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable; Observations/Suivis/BehaviorReport nullable.
- Passation convention (ref: `capability_reports`): export → réimport as active records + year archive; defensive `?? []`. Archiving: `StudentArchive.data` JSON additive keys.
- YP-93C design: `collaboration_notifications` avec class_id NOT NULL, module/record_id/action, `idempotency_key` nullable (colonne dédiée, jamais dans le texte), read_at; destinataires calculés serveur via `getCollaborationRecipients` (partages acceptés, expéditeur exclu, Alias exclus); title/body génériques serveur, jamais de contenu pédagogique/médical; GET filtre à la lecture (révocation = exclusion de la réponse, pas de suppression); read idempotent; memory-db en syntaxes Prisma standard.
- Hard constraints: no PDF-system refactor; assistant and protected modules read-only; migrations additive only; pas de fusion des tables de notifications (YP-93D); YP-93C backend uniquement — aucun composant React/navigation/notification administrative modifiée.

## Open questions & assumptions

- **Déploiements en attente**: YP-90B (à relancer; SQL à rejouer avec correctif #1075), correctif SQL `behavior_reports` et migration Prisma `20261210000000` (hors périmètre, en attente de validation).
- YP-93C: SQL non testé sur Infomaniak (pas d'accès); 9 cas de sécurité A/B/C/D à exécuter en production après exécution du SQL `docs/sql-yp-93c-collaboration-notifications.sql`.
- À vérifier en déploiement: YP-88C SQL exécuté (`SHOW COLUMNS FROM carnet_notes;`); lignes `_prisma_migrations`; `academy_url` seedé; tests fonctionnels à deux comptes.
- YP-90B: alias read-state untraceable; notifications d'incident manuelles en V1; ~20 dernières affichées; les éditions ne re-notifient pas.
- YP-89B: validation user requise pour fusion partage + `class_team_members`; droits de suppression invité en attente.
- YP-86H corrective fix pending user decision.
- Unresolved: évaluations sans classe en production malgré schéma; confirmer active-year sur les comptes de test.
- Restoration 500 (`$transaction` manquant) fix optionnel mais recommandé.
- Erreur navigateur "useAuth must be used within AuthProvider" sur fichiers non modifiés — vérifier avant/au déploiement.