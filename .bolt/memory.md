# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app deployed at yxoriaplan.maxpad.ch on Infomaniak; beta-testers in production, behavior must stay stable across deploys.
- Modules: Élèves, Absences, Journal, Observations, Suivis, Entretiens, Horaire, Alias, Devoirs, Évaluations, Capacités transversales, Passations, Replacement Assistant, Carnet.
- Carnet: two content types — notes rapides (`carnet_notes`) and résumés de journée (`day_summaries`); fully client-side loaded in `CarnetPage.tsx`. Since YP-88C both are collaborative: `class_id` nullable on both models (NULL = personal, set = class-linked).
- "Assistant de remplacement": read-only synthetic view aggregating existing data (no AI). YP-88C: class notes/summaries must feed it and "Préparation du remplaçant" per visibility rules.
- "PDF Élève" export in Élèves tab: section list/order driven by `DOSSIER_EXPORT_SECTIONS`. "PDF Carnet" (YP-85B): single PDF, two sections, selection-based, 100 % client-side.

## Brand personality & voice

- Communication in French (user's working language).
- Concise, structured deliverables: announce files + strategy before coding; after, deliver modified-files list + test procedure.
- User issues highly prescriptive, analysis-first missions with strict scope constraints (explicit "ne pas modifier" lists); expects surgical, purely additive changes. Analysis-only missions are common — deliver plan, end with a "par quoi démarrer" question.

## Visual design & UX direction

- Carnet: two columns (Résumés left, Notes right), single search bar, per-column "aucun résultat" empty states.
- YP-85B selection mode: "Sélectionner"/"Terminer" toggle, checkbox per card, blue border+ring on selected, "Exporter PDF" only in selection mode with counter.
- YP-88C additions: "Note de classe" button in header (dedicated form: contenu, important remplaçant, classe selector); class selector in day-summary form; class-list includes shared classes with 👥 marking, read-only classes grayed out; discrete class badge `[5H-A]` or `[👥 5H-A]` on class items, none on personal ones. Filter bar (cumulable: Classe Toutes/Personnel/spécifique, Type, date début/fin, Auteur Tous/Moi) + Réinitialiser, above columns, search stays on top.
- "À retenir aujourd'hui" block: amber-bordered panel top of ReplacementAssistantPage, Lucide icons, shown only when ≥1 item.
- PDF conventions: Yxoria header (logo + title + date), shared footer (pdf-footer.ts), section cards like entretiens; empty = italic gray "Aucune … enregistrée."; `page-break-inside: avoid`. Carnet PDF adds class badge on class-linked items and respects active filters.
- Absences model: date, période (Journée complète/Matin/Après-midi + optional heures), motif closed list ("Autre" free text), remarques; newest-first in app and PDF.
- Note: `btn-outline` class doesn't exist — use `btn-secondary`.

## Decisions, constraints & rationale

- Monorepo: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist`; `@/` alias → `src/`; routes in `server/src/routes/`.
- API base URL via `VITE_API_URL` (`client/src/lib/api.ts`), prod fallback `https://yxoriaplan.maxpad.ch/api`; backend falls back to in-memory storage without `DATABASE_URL` (dev-only, tolerates invalid filters, can mask schema mismatches).
- Ticketing codes: YP-02, YP-66, YP-75b, YP-77, YP-78, YP-78A, YP-83A/B, YP-84A/B, YP-85A/B, YP-86A–J, YP-88A–C.
- **Sharing rules (validated)**: read = visible class via `getVisibleClassIds(userId, schoolYearId, aliasAccess)` (`server/src/lib/share-helpers.ts`, alias mask after visibility; individual rows `class_id = null` private); write = `canManageClassRecord` (owner OR write share), alias checks on create and on old/new class at update. Lesson YP-86J: never filter rows by `school_year_id` in GETs (caused YP-86H prod failures in observations/tracking/absences/evaluations).
- Entretiens (team-only) and Carnet personal items (`user_id` strict) are outside the sharing system.
- **YP-88C implemented**: additive migration `20261209000000_add_carnet_class_id` — `class_id Int?` + index + FK `ON DELETE SET NULL` on both CarnetNote and DaySummary (class deletion converts items back to personal, no data loss). Day-summary uniqueness moved to (user, date, class); MySQL ignores NULL in unique keys so personal-summary uniqueness per day is enforced applicatively in `day-summaries.ts` (409). Routes: GET extends to visible classes; writes via `canManageClassRecord`. Client: extended `api.ts` types/calls; CarnetPage rebuilt with class forms, badges, filters, PDF class badge. Deploy order: server first.
- Schema lesson (YP-78A): verify `class_id` nullability per model — `Evaluation.class_id` non-nullable, unlike Devoirs/Observations/Suivis/Absences.
- Hard constraints: no PDF-system refactor; assistant and protected modules (bilans lecture, pensée créatrice, PDF, synthèses, année scolaire) read-only.

## Open questions & assumptions

- YP-88C prod validation pending: two-account cross-tests (owner A / guest B read then write) on class notes and summaries; dev memory storage masks some server checks.
- YP-86H corrective fix (remove row-level year filter in observations/tracking/absences/evaluations GETs) still pending user decision; audit-only so far.
- Unresolved: why production contains class-less evaluations if schema forbids them; confirm active-year values on both test accounts.
- Unverified whether other pages filter by user client-side (full audit pending before later phases).
- Restoration 500 (`$transaction` missing) fix optional but recommended.