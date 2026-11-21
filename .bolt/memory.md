# Project memory

## Product intent & audience

- YxoriaPlan: scheduling/planning web app deployed at yxoriaplan.maxpad.ch on Infomaniak.
- End users include beta-testers in production; functional behavior must remain stable across deploys.

## Brand personality & voice

- Communication delivered in French (user’s working language).
- Technical responses favor concise, structured deliverables (files, procedures, synthesis).

## Visual design & UX direction

- Schedule exceptions feature uses immediate badge feedback with “Classe” / “Perso” labels.
- Production UI parity must be preserved during environment/config changes.

## Decisions, constraints & rationale

- Monorepo-style layout: `client/` (React + Vite + Tailwind + Lucide) and a separate Express backend serving `client/dist` in production.
- Path alias `@/` → `src/` for client imports (per authoritative `.bolt/prompt`).
- API base URL now driven by Vite env var `VITE_API_URL` (read in `client/src/lib/api.ts`) with production fallback `https://yxoriaplan.maxpad.ch/api`.
- Env files: `client/.env.development` → `http://localhost:3000/api`; `client/.env.production` → production URL.
- Backend routes and code untouched; only client config + typing added (`client/src/vite-env.d.ts`).
- Vite dev proxy already exists and acts as local relay fallback.
- Backend falls back to in-memory storage when `DATABASE_URL` is unset (dev only; data resets on restart).

## Open questions & assumptions

- Assumed no CI env-var overrides needed on Infomaniak (Vite bakes production URL at build time).
- Unverified whether other client modules hardcode API URLs beyond `client/src/lib/api.ts`.
- Ticketing scheme appears to use codes like YP-02; tracking system not specified.