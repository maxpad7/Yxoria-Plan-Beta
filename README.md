# Yxoria Plan

SaaS application for teachers.

## Architecture

| Layer       | Technology                         |
| ----------- | ---------------------------------- |
| Frontend    | React 18 + TypeScript + Vite       |
| Backend     | Node.js + Express + TypeScript     |
| Database    | MySQL + Prisma ORM                 |
| Auth        | JWT + bcrypt                       |
| Payment     | Stripe                             |
| Hosting     | Infomaniak                         |

## Project Structure

```
yxoria-plan/
├── client/          # React frontend (Vite + TypeScript + Tailwind)
├── server/          # Express API (TypeScript)
├── database/        # Prisma schema (MySQL)
├── docs/            # Documentation
├── .env.example     # Environment variables template
└── package.json     # Root monorepo (npm workspaces)
```

## Prerequisites

- Node.js >= 18
- MySQL database (Infomaniak or local)

## Installation

```bash
npm install
```

## Development

```bash
npm run dev
```

This starts both the client (http://localhost:5173) and the server (http://localhost:3000) concurrently.

## Environment Variables

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

## Build

```bash
npm run build
```

## License

Private - All rights reserved.
