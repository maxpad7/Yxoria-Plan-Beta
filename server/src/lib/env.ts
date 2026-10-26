import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load .env once, before any module reads process.env.
// ES modules hoist and evaluate imports depth-first before the importer's
// body runs, so modules that read env at top level (prisma.ts, jwt.ts) must
// import this module FIRST to guarantee dotenv has populated process.env.
//
// dotenv.config is idempotent: repeated calls only re-parse if .env changed.

const envCandidates = ['../.env', './.env', '.env'];
for (const p of envCandidates) {
  const resolved = path.resolve(process.cwd(), p);
  if (fs.existsSync(resolved)) {
    dotenv.config({ path: p });
    break;
  }
}

export {};
