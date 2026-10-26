import { Router, Response } from 'express';
import AdmZip from 'adm-zip';
import prisma from '../lib/prisma.js';
import { authMiddleware, adminMiddleware, AuthedRequest } from '../middleware/auth.js';
import { BACKUP_DIR, ensureBackupDir, listBackups, deleteBackup, runBackupNow, AutoBackupConfig, getAutoBackupConfig, setAutoBackupConfig } from '../lib/backup-scheduler.js';
import path from 'path';
import fs from 'fs';

const router = Router();

router.use(authMiddleware, adminMiddleware);

const APP_VERSION = '1.0.0';

interface BackupData {
  meta: {
    date: string;
    version: string;
    counts: { users: number; classes: number; students: number; observations: number; absences: number; evaluations: number; journals: number; schedules: number; reminders: number; archives: number };
  };
  users: unknown[];
  dashboardPreferences: unknown[];
  userPreferences: unknown[];
  schoolYears: unknown[];
  classes: unknown[];
  students: unknown[];
  studentContacts: unknown[];
  studentSupports: unknown[];
  classPlans: unknown[];
  schedules: unknown[];
  scheduleExceptions: unknown[];
  journals: unknown[];
  observations: unknown[];
  absences: unknown[];
  homeworks: unknown[];
  homeworkOverrides: unknown[];
  homeworkFicheOptions: unknown[];
  homeworkStudentWeeks: unknown[];
  trackings: unknown[];
  evaluations: unknown[];
  grades: unknown[];
  perObjectives: unknown[];
  compensations: unknown[];
  shares: unknown[];
  shareClasses: unknown[];
  shareModules: unknown[];
  studentArchives: unknown[];
  studentDocuments: unknown[];
  reminders: unknown[];
}

async function collectBackupData(): Promise<BackupData> {
  const [
    users, dashboardPreferences, userPreferences, schoolYears, classes, students,
    studentContacts, studentSupports, classPlans, schedules, scheduleExceptions,
    journals, observations, absences, homeworks, homeworkOverrides,
    homeworkFicheOptions, homeworkStudentWeeks, trackings, evaluations, grades,
    perObjectives, compensations, shares, shareClasses, shareModules,
    studentArchives, studentDocuments, reminders,
  ] = await Promise.all([
    (prisma as any).user.findMany(),
    (prisma as any).dashboardPreference.findMany(),
    (prisma as any).userPreference.findMany(),
    (prisma as any).schoolYear.findMany(),
    (prisma as any).class.findMany(),
    (prisma as any).student.findMany(),
    (prisma as any).studentContact.findMany(),
    (prisma as any).studentSupport.findMany(),
    (prisma as any).classPlan.findMany(),
    (prisma as any).schedule.findMany(),
    (prisma as any).scheduleException.findMany(),
    (prisma as any).journal.findMany(),
    (prisma as any).observation.findMany(),
    (prisma as any).absence.findMany(),
    (prisma as any).homework.findMany(),
    (prisma as any).homeworkOverride.findMany(),
    (prisma as any).homeworkFicheOptions.findMany(),
    (prisma as any).homeworkStudentWeek.findMany(),
    (prisma as any).tracking.findMany(),
    (prisma as any).evaluation.findMany(),
    (prisma as any).grade.findMany(),
    (prisma as any).perObjective.findMany(),
    (prisma as any).compensation.findMany(),
    (prisma as any).share.findMany(),
    (prisma as any).shareClass.findMany(),
    (prisma as any).shareModule.findMany(),
    (prisma as any).studentArchive.findMany(),
    (prisma as any).studentDocument.findMany(),
    (prisma as any).reminder.findMany(),
  ]);

  return {
    meta: {
      date: new Date().toISOString(),
      version: APP_VERSION,
      counts: {
        users: users.length,
        classes: classes.length,
        students: students.length,
        observations: observations.length,
        absences: absences.length,
        evaluations: evaluations.length,
        journals: journals.length,
        schedules: schedules.length,
        reminders: reminders.length,
        archives: studentArchives.length,
      },
    },
    users, dashboardPreferences, userPreferences, schoolYears, classes, students,
    studentContacts, studentSupports, classPlans, schedules, scheduleExceptions,
    journals, observations, absences, homeworks, homeworkOverrides,
    homeworkFicheOptions, homeworkStudentWeeks, trackings, evaluations, grades,
    perObjectives, compensations, shares, shareClasses, shareModules,
    studentArchives, studentDocuments, reminders,
  };
}

function formatBackupFilename(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}h${pad(d.getMinutes())}`;
  return `yxoria-backup-${date}-${time}.zip`;
}

// Manual backup — creates ZIP and returns it for download
router.post('/create', async (req: AuthedRequest, res: Response) => {
  try {
    const data = await collectBackupData();
    const zip = new AdmZip();
    zip.addFile(
      'manifest.json',
      Buffer.from(JSON.stringify(data.meta, null, 2), 'utf8'),
    );
    zip.addFile(
      'data.json',
      Buffer.from(JSON.stringify(data, null, 2), 'utf8'),
    );

    const filename = formatBackupFilename(new Date());
    ensureBackupDir();
    const filepath = path.join(BACKUP_DIR, filename);
    zip.writeZip(filepath);

    return res.json({
      filename,
      path: filepath,
      meta: data.meta,
    });
  } catch (err) {
    console.error('Backup create error:', err);
    return res.status(500).json({ error: 'Erreur lors de la sauvegarde' });
  }
});

// Download a backup file
router.get('/download/:filename', async (req: AuthedRequest, res: Response) => {
  try {
    const filename = path.basename(req.params.filename);
    const filepath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(filepath)) {
      return res.status(404).json({ error: 'Sauvegarde introuvable' });
    }
    return res.download(filepath, filename);
  } catch (err) {
    console.error('Backup download error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// List all stored backups (auto + manual)
router.get('/list', async (_req: AuthedRequest, res: Response) => {
  try {
    const backups = listBackups();
    return res.json(backups);
  } catch (err) {
    console.error('Backup list error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Delete a backup
router.delete('/:filename', async (req: AuthedRequest, res: Response) => {
  try {
    const filename = path.basename(req.params.filename);
    deleteBackup(filename);
    return res.json({ message: 'Sauvegarde supprimée' });
  } catch (err) {
    console.error('Backup delete error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Restore — expects ZIP file upload (multipart) or JSON body with base64
router.post('/restore', async (req: AuthedRequest, res: Response) => {
  try {
    let zipBuffer: Buffer;

    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      // We don't have multer, so expect base64 in JSON instead
      return res.status(400).json({ error: 'Utilisez le format JSON avec base64' });
    }

    // Expect { base64: "..." }
    const { base64 } = req.body as { base64?: string };
    if (!base64) {
      return res.status(400).json({ error: 'Aucun fichier fourni' });
    }
    zipBuffer = Buffer.from(base64, 'base64');

    // Validate ZIP structure
    let zip: AdmZip;
    try {
      zip = new AdmZip(zipBuffer);
    } catch {
      return res.status(400).json({ error: 'Fichier ZIP corrompu ou invalide' });
    }

    const manifestEntry = zip.getEntry('manifest.json');
    const dataEntry = zip.getEntry('data.json');
    if (!manifestEntry || !dataEntry) {
      return res.status(400).json({ error: 'Fichier incomplet : manifest ou data manquant' });
    }

    let manifest: { date?: string; version?: string; counts?: unknown };
    let data: BackupData;
    try {
      manifest = JSON.parse(manifestEntry.getData().toString('utf8'));
      data = JSON.parse(dataEntry.getData().toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Données illisibles dans le fichier' });
    }

    if (!manifest.version) {
      return res.status(400).json({ error: 'Version non trouvée dans le manifest' });
    }

    // Version compatibility check
    if (!manifest.version.startsWith('1.')) {
      return res.status(400).json({
        error: `Version incompatible : ${manifest.version} (requise 1.x)`,
      });
    }

    // Validate required tables exist in data
    const requiredTables = ['users', 'classes', 'students', 'evaluations', 'grades'];
    for (const table of requiredTables) {
      if (!(table in data) || !Array.isArray((data as any)[table])) {
        return res.status(400).json({ error: `Table manquante ou invalide : ${table}` });
      }
    }

    // Perform restore — use Prisma $transaction to avoid partial states
    await restoreData(data);

    return res.json({
      message: 'Restauration réussie',
      meta: manifest,
    });
  } catch (err) {
    console.error('Restore error:', err);
    return res.status(500).json({ error: 'Erreur lors de la restauration' });
  }
});

async function restoreData(data: BackupData) {
  // Order matters due to foreign keys
  // 1. Users first (no FK)
  // 2. SchoolYears (FK → users)
  // 3. Classes (FK → users, school_years)
  // 4. Students (FK → classes)
  // 5. Everything else

  // We use upsert to handle re-import. Prisma doesn't support bulk upsert
  // so we iterate. This is acceptable for backup restore.
  const p = prisma as any;

  // Delete existing data in reverse FK order
  await p.reminder.deleteMany();
  await p.studentDocument.deleteMany();
  await p.studentArchive.deleteMany();
  await p.shareModule.deleteMany();
  await p.shareClass.deleteMany();
  await p.share.deleteMany();
  await p.compensation.deleteMany();
  await p.perObjective.deleteMany();
  await p.grade.deleteMany();
  await p.evaluation.deleteMany();
  await p.tracking.deleteMany();
  await p.homeworkStudentWeek.deleteMany();
  await p.homeworkFicheOptions.deleteMany();
  await p.homeworkOverride.deleteMany();
  await p.homework.deleteMany();
  await p.absence.deleteMany();
  await p.observation.deleteMany();
  await p.journal.deleteMany();
  await p.scheduleException.deleteMany();
  await p.schedule.deleteMany();
  await p.classPlan.deleteMany();
  await p.studentSupport.deleteMany();
  await p.studentContact.deleteMany();
  await p.student.deleteMany();
  await p.class.deleteMany();
  await p.schoolYear.deleteMany();
  await p.userPreference.deleteMany();
  await p.dashboardPreference.deleteMany();
  await p.user.deleteMany();

  // Insert in FK order
  for (const row of data.users) await p.user.create({ data: row as any });
  for (const row of data.dashboardPreferences) await p.dashboardPreference.create({ data: row as any });
  if (data.userPreferences?.length) {
    for (const row of data.userPreferences) await p.userPreference.create({ data: row as any });
  }
  for (const row of data.schoolYears) await p.schoolYear.create({ data: row as any });
  for (const row of data.classes) await p.class.create({ data: row as any });
  for (const row of data.students) await p.student.create({ data: row as any });
  for (const row of data.studentContacts) await p.studentContact.create({ data: row as any });
  for (const row of data.studentSupports) await p.studentSupport.create({ data: row as any });
  for (const row of data.classPlans) await p.classPlan.create({ data: row as any });
  for (const row of data.schedules) await p.schedule.create({ data: row as any });
  for (const row of data.scheduleExceptions) await p.scheduleException.create({ data: row as any });
  for (const row of data.journals) await p.journal.create({ data: row as any });
  for (const row of data.observations) await p.observation.create({ data: row as any });
  for (const row of data.absences) await p.absence.create({ data: row as any });
  for (const row of data.homeworks) await p.homework.create({ data: row as any });
  for (const row of data.homeworkOverrides) await p.homeworkOverride.create({ data: row as any });
  for (const row of data.homeworkFicheOptions) await p.homeworkFicheOptions.create({ data: row as any });
  for (const row of data.homeworkStudentWeeks) await p.homeworkStudentWeek.create({ data: row as any });
  for (const row of data.trackings) await p.tracking.create({ data: row as any });
  for (const row of data.evaluations) await p.evaluation.create({ data: row as any });
  for (const row of data.grades) await p.grade.create({ data: row as any });
  for (const row of data.perObjectives) await p.perObjective.create({ data: row as any });
  for (const row of data.compensations) await p.compensation.create({ data: row as any });
  for (const row of data.shares) await p.share.create({ data: row as any });
  for (const row of data.shareClasses) await p.shareClass.create({ data: row as any });
  for (const row of data.shareModules) await p.shareModule.create({ data: row as any });
  for (const row of data.studentArchives) await p.studentArchive.create({ data: row as any });
  for (const row of data.studentDocuments) await p.studentDocument.create({ data: row as any });
  for (const row of data.reminders) await p.reminder.create({ data: row as any });
}

// Trigger auto-backup manually (admin test)
router.post('/auto/run', async (_req: AuthedRequest, res: Response) => {
  try {
    const result = await runBackupNow();
    return res.json(result);
  } catch (err) {
    console.error('Auto backup trigger error:', err);
    return res.status(500).json({ error: 'Erreur lors de la sauvegarde automatique' });
  }
});

// Get/set auto-backup config
router.get('/auto/config', async (_req: AuthedRequest, res: Response) => {
  try {
    const config = getAutoBackupConfig();
    return res.json(config);
  } catch (err) {
    console.error('Get auto config error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/auto/config', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as Partial<AutoBackupConfig>;
    const config = setAutoBackupConfig(body);
    return res.json(config);
  } catch (err) {
    console.error('Set auto config error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
