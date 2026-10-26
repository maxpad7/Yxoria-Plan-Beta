import './env.js';
import { PrismaClient } from '@prisma/client';
import { createMemoryClient, MemoryPrismaClient } from './memory-db.js';

type DbClient = PrismaClient | MemoryPrismaClient;

const isProduction = process.env.NODE_ENV === 'production';

function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  if (!url || url.trim() === '') return false;
  if (url.includes('your-') || url.includes('placeholder') || url.includes('password@localhost')) {
    return false;
  }
  return true;
}

let client: DbClient;

if (isProduction) {
  if (!isDatabaseConfigured()) {
    console.error('[DB] ERREUR FATALE — NODE_ENV=production mais DATABASE_URL invalide ou absente.');
    console.error('[DB] Configurez DATABASE_URL pointant vers votre MySQL Infomaniak dans le panel Infomaniak.');
    process.exit(1);
  }
  client = new PrismaClient();
  console.log('[DB] Mode production — Prisma/MySQL activé');
} else if (isDatabaseConfigured()) {
  client = new PrismaClient();
  console.log('[DB] Mode développement — Prisma/MySQL (DATABASE_URL détectée)');
} else {
  client = createMemoryClient();
  console.log('[DB] Mode développement local — stockage en mémoire volatile (MySQL non configuré)');
  console.log('[DB] ⚠️  Les données seront perdues au redémarrage. Définissez DATABASE_URL pour utiliser MySQL.');
}

export default client;
