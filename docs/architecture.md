# Yxoria Plan — Architecture

## Overview

Yxoria Plan is a SaaS application for teachers, built with a monorepo structure using npm workspaces.

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS
- **Backend**: Node.js + Express + TypeScript
- **Database**: MySQL + Prisma ORM
- **Authentication**: JWT + bcrypt
- **Payment**: Stripe
- **Hosting**: Infomaniak

## Monorepo Structure

```
yxoria-plan/
├── client/              # Frontend (Vite dev server, port 5173)
│   ├── src/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.ts   # Proxy /api -> localhost:3000
│   ├── tsconfig.json
│   ├── eslint.config.js
│   ├── tailwind.config.js
│   └── package.json
├── server/              # Backend (Express, port 3000)
│   ├── src/
│   │   └── index.ts     # Express entry point
│   ├── tsconfig.json
│   ├── eslint.config.mjs
│   └── package.json
├── database/            # Prisma schema
│   └── schema.prisma    # MySQL schema
├── docs/                # Documentation
├── .env.example         # Environment variables template
├── package.json         # Root monorepo (npm workspaces)
└── README.md
```

## Development Workflow

- `npm run dev` — starts both client and server concurrently
- Client: http://localhost:5173
- Server: http://localhost:3000
- API proxy: Vite proxies `/api/*` requests to the Express server

## Database

- Prisma schema: `database/schema.prisma`
- Prisma commands run from the `server/` directory:
  - `npx prisma generate` — generate Prisma Client
  - `npx prisma migrate dev` — create and apply migrations
  - `npx prisma studio` — open Prisma Studio

## API Conventions

- All API routes are prefixed with `/api`
- JSON request and response bodies
- JWT authentication via `Authorization: Bearer <token>` header

## Deployment (Infomaniak)

1. **Client**: `npm run build --workspace client` → deploy `client/dist/`
2. **Server**: `npm run build --workspace server` → deploy `server/dist/`
3. **Database**: MySQL on Infomaniak
4. Set production environment variables on Infomaniak dashboard
