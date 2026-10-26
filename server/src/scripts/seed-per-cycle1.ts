import { PrismaClient } from '@prisma/client';
import { createMemoryClient, MemoryPrismaClient } from '../lib/memory-db.js';
import bcrypt from 'bcryptjs';

type DbClient = PrismaClient | MemoryPrismaClient;

function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  if (!url || url.trim() === '') return false;
  if (url.includes('your-') || url.includes('placeholder') || url.includes('password@localhost')) {
    return false;
  }
  return true;
}

interface SeedObjective {
  code: string;
  title: string;
  cycle: string;
  discipline: string;
}

const CYCLE_1_OBJECTIVES: SeedObjective[] = [
  // Langues - Français
  { code: 'L1 11-12', cycle: 'Cycle 1', discipline: 'Langues', title: "Lire et écrire des textes d'usage familier et scolaire et s'approprier le système de la langue écrite" },
  { code: 'L1 13-14', cycle: 'Cycle 1', discipline: 'Langues', title: "Comprendre et produire des textes oraux d'usage familier et scolaire" },
  { code: 'L1 15', cycle: 'Cycle 1', discipline: 'Langues', title: "Apprécier des ouvrages littéraires" },
  { code: 'L1 16', cycle: 'Cycle 1', discipline: 'Langues', title: "Observer le fonctionnement de la langue et s'approprier des outils de base pour comprendre et produire des textes" },
  { code: 'L1 17', cycle: 'Cycle 1', discipline: 'Langues', title: "Identifier l'organisation et le fonctionnement de la langue par l'observation et la manipulation d'autres langues" },
  { code: 'L1 18', cycle: 'Cycle 1', discipline: 'Langues', title: "Découvrir et utiliser la technique de l'écriture et les instruments de la communication" },

  // Mathématiques et Sciences de la nature
  { code: 'MSN 11', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Explorer l'espace" },
  { code: 'MSN 12', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Poser et résoudre des problèmes pour construire et structurer des représentations des nombres naturels" },
  { code: 'MSN 13', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Résoudre des problèmes additifs" },
  { code: 'MSN 14', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Comparer et sérier des grandeurs" },
  { code: 'MSN 15', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Représenter des phénomènes naturels, techniques ou des situations mathématiques" },
  { code: 'MSN 16', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Explorer des phénomènes naturels et des technologies" },
  { code: 'MSN 17', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Construire son schéma corporel pour tenir compte de ses besoins" },
  { code: 'MSN 18', cycle: 'Cycle 1', discipline: 'Mathématiques et Sciences de la nature', title: "Explorer l'unité et la diversité du vivant" },

  // Sciences humaines et sociales
  { code: 'SHS 11', cycle: 'Cycle 1', discipline: 'Sciences humaines et sociales', title: "Se situer dans son contexte spatial et social" },
  { code: 'SHS 12', cycle: 'Cycle 1', discipline: 'Sciences humaines et sociales', title: "Se situer dans son contexte temporel et social" },
  { code: 'SHS 13', cycle: 'Cycle 1', discipline: 'Sciences humaines et sociales', title: "S'approprier, en situation, des outils pertinents pour découvrir et se questionner sur des problématiques de Sciences humaines et sociales" },

  // Arts
  { code: 'A 11', cycle: 'Cycle 1', discipline: 'Arts', title: "Représenter et exprimer une idée, un imaginaire, une émotion par la pratique des différents langages artistiques" },
  { code: 'A 12', cycle: 'Cycle 1', discipline: 'Arts', title: "Mobiliser ses perceptions sensorielles" },
  { code: 'A 13', cycle: 'Cycle 1', discipline: 'Arts', title: "Explorer diverses techniques plastiques, artisanales et musicales" },
  { code: 'A 14', cycle: 'Cycle 1', discipline: 'Arts', title: "Rencontrer divers domaines et cultures artistiques" },

  // Corps et mouvement
  { code: 'CM 11', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Expérimenter différentes fonctions et réactions du corps" },
  { code: 'CM 12', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Développer ses capacités psychomotrices et s'exprimer avec son corps" },
  { code: 'CM 13', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Acquérir des habiletés motrices" },
  { code: 'CM 14', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Acquérir des comportements et habiletés élémentaires du jeu" },
  { code: 'CM 15', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Détecter le caractère sensitif des aliments et utiliser un vocabulaire spécifique" },
  { code: 'CM 16', cycle: 'Cycle 1', discipline: 'Corps et mouvement', title: "Percevoir l'importance de l'alimentation" },

  // Éducation numérique
  { code: 'EN 11', cycle: 'Cycle 1', discipline: 'Éducation numérique', title: "S'initier à un regard sélectif et critique face aux médias" },
  { code: 'EN 12', cycle: 'Cycle 1', discipline: 'Éducation numérique', title: "Découvrir la science informatique" },
  { code: 'EN 13', cycle: 'Cycle 1', discipline: 'Éducation numérique', title: "Découvrir et utiliser des outils numériques" },

  // Formation générale
  { code: 'FG 12', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Reconnaître ses besoins fondamentaux en matière de santé et ses possibilités d'action pour y répondre" },
  { code: 'FG 13', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Faire des choix dans des situations scolaires variées" },
  { code: 'FG 14-15', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Participer à la construction de règles facilitant la vie et l'intégration à l'école et les appliquer" },
  { code: 'FG 16-17', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Reconnaître l'incidence des comportements humains sur l'environnement" },
  { code: 'FG 18', cycle: 'Cycle 1', discipline: 'Formation générale', title: "Se situer à la fois comme individu et comme membre de différents groupes" },
];

async function getOrCreateAdminUser(db: DbClient): Promise<number> {
  const email = 'per-seed@yxoria.local';
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return existing.id;

  const saltRounds = 10;
  const passwordHash = bcrypt.hashSync('per-seed-temp', saltRounds);
  const user = await db.user.create({
    data: {
      firstname: 'PER',
      lastname: 'Seed',
      email,
      password_hash: passwordHash,
      role: 'admin',
      is_active: true,
    },
  });
  return user.id;
}

async function seed() {
  const db: DbClient = isDatabaseConfigured() ? new PrismaClient() : createMemoryClient();
  const mode = isDatabaseConfigured() ? 'Prisma/MySQL' : 'mémoire locale';
  console.log(`\n[SEED] Mode: ${mode}`);
  console.log(`[SEED] Importation des objectifs PER Cycle 1...`);

  const userId = await getOrCreateAdminUser(db);
  console.log(`[SEED] Utilisateur seed: ID=${userId}`);

  let imported = 0;
  let skipped = 0;

  const byDiscipline: Record<string, number> = {};

  for (const obj of CYCLE_1_OBJECTIVES) {
    const existing = await (db as any).perObjective.findMany({
      where: { user_id: userId, code: obj.code },
    });

    if (existing && existing.length > 0) {
      skipped++;
      byDiscipline[obj.discipline] = (byDiscipline[obj.discipline] ?? 0) + 1;
      continue;
    }

    await (db as any).perObjective.create({
      data: {
        user_id: userId,
        code: obj.code,
        title: obj.title,
        cycle: obj.cycle,
        discipline: obj.discipline,
        domain: '',
      },
    });
    imported++;
    byDiscipline[obj.discipline] = (byDiscipline[obj.discipline] ?? 0) + 1;
  }

  const total = imported + skipped;
  console.log(`\n========================================`);
  console.log(`  RÉSULTAT DE L'IMPORT PER CYCLE 1`);
  console.log(`========================================`);
  console.log(`  Objectifs importés :  ${imported}`);
  console.log(`  Objectifs existants:  ${skipped} (ignorés — déjà présents)`);
  console.log(`  Total Cycle 1:       ${total}`);
  console.log(`----------------------------------------`);
  console.log(`  Par discipline:`);
  for (const [disc, count] of Object.entries(byDiscipline).sort()) {
    console.log(`    ${disc}: ${count}`);
  }
  console.log(`========================================\n`);

  if (isDatabaseConfigured()) {
    await (db as PrismaClient).$disconnect();
  }
}

seed().catch((err) => {
  console.error('[SEED] Erreur:', err);
  process.exit(1);
});
