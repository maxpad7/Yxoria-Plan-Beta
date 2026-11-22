# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app deployed at yxoriaplan.maxpad.ch on Infomaniak.
- End users include beta-testers in production; functional behavior must remain stable across deploys.
- "Assistant de remplacement" feature: read-only synthetic view for substitute teachers, aggregating existing data across modules (no AI, no generated summaries).

## Brand personality & voice

- Communication delivered in French (user's working language).
- Technical responses favor concise, structured deliverables (files, procedures, synthesis).
- Surgical precision expected: announce files + strategy before coding, then deliver modified-files list + test procedure after.

## Visual design & UX direction

- "À retenir aujourd'hui" block: amber-bordered panel at top of ReplacementAssistantPage, list with Lucide icons, shown only when ≥1 item exists.
- Badge/label patterns: immediate visual feedback (e.g. "Classe"/"Perso" labels for exceptions).
- Production UI parity must be preserved during environment/config changes.
- Notes truncated to 140 chars in synthetic view; full text remains in source sections.

## Decisions, constraints & rationale

- Monorepo-style layout: `client/` (React + Vite + Tailwind + Lucide) and Express backend serving `client/dist` in production.
- Path alias `@/` → `src/` for client imports (per authoritative `.bolt/prompt`).
- API base URL driven by Vite env var `VITE_API_URL` (`client/src/lib/api.ts`); production fallback `https://yxoriaplan.maxpad.ch/api`.
- Backend falls back to in-memory storage when `DATABASE_URL` unset (dev only).
- Phase 2 Assistant de remplacement: only `client/src/pages/ReplacementAssistantPage.tsx` modified — no migration, no new tables, no writes, no other modules touched.
- Data sources for synthesis block (all read-only, existing APIs): entretiens du jour, rappels du jour, notes du carnet du jour, observations (7-day window), suivis (7-day window).
- Priority order in block: 1) entretiens 2) rappels 3) notes carnet 4) observations 5) suivis.
- Observations/suivis filtered to 7 days before displayed date; entretiens/rappels/notes match exact displayed date.
- Absolute prohibition: never modify Journal, Observations, Suivis, Entretiens, Horaire, Élèves, or Alias modules — assistant reads only.

## Open questions & assumptions

- Assumed no CI env-var overrides needed on Infomaniak (Vite bakes production URL at build time).
- Unverified whether other client modules hardcode API URLs beyond `client/src/lib/api.ts`.
- Ticketing scheme appears to use codes like YP-02; tracking system not specified.
- Unverified whether 7-day observation/suivi window matches user's definition of "récentes" — may need adjustment.