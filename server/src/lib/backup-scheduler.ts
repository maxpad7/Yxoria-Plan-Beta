import AdmZip from 'adm-zip';
import path from 'path';
import fs from 'fs';
import prisma from './prisma.js';

export const BACKUP_DIR = path.resolve(process.cwd(), 'backups');

export function ensureBackupDir(): void {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

export interface AutoBackupConfig {
  enabled: boolean;
  frequency: 'daily' | 'weekly' | 'disabled';
  time: string; // "HH:MM"
  maxKeep: number;
}

const CONFIG_FILE = path.join(BACKUP_DIR, 'auto-config.json');

const DEFAULT_CONFIG: AutoBackupConfig = {
  enabled: false,
  frequency: 'disabled',
  time: '22:00',
  maxKeep: 30,
};

export function getAutoBackupConfig(): AutoBackupConfig {
  try {
    ensureBackupDir();
    if (!fs.existsSync(CONFIG_FILE)) return { ...DEFAULT_CONFIG };
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AutoBackupConfig>;
    return {
      enabled: parsed.enabled ?? false,
      frequency: parsed.frequency ?? 'disabled',
      time: parsed.time ?? '22:00',
      maxKeep: parsed.maxKeep ?? 30,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function setAutoBackupConfig(partial: Partial<AutoBackupConfig>): AutoBackupConfig {
  const current = getAutoBackupConfig();
  const next: AutoBackupConfig = {
    enabled: partial.enabled ?? current.enabled,
    frequency: partial.frequency ?? current.frequency,
    time: partial.time ?? current.time,
    maxKeep: partial.maxKeep ?? current.maxKeep,
  };
  ensureBackupDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2));
  return next;
}

export interface BackupFile {
  filename: string;
  size: number;
  createdDate: Date;
  auto: boolean;
}

export function listBackups(): BackupFile[] {
  ensureBackupDir();
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.zip'));
  return files
    .map((filename) => {
      const filepath = path.join(BACKUP_DIR, filename);
      const stat = fs.statSync(filepath);
      return {
        filename,
        size: stat.size,
        createdDate: stat.mtime,
        auto: filename.startsWith('yxoria-auto-backup-'),
      };
    })
    .sort((a, b) => b.createdDate.getTime() - a.createdDate.getTime());
}

export function deleteBackup(filename: string): void {
  const filepath = path.join(BACKUP_DIR, path.basename(filename));
  if (fs.existsSync(filepath)) {
    fs.unlinkSync(filepath);
  }
}

function formatBackupFilename(d: Date, auto: boolean): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}h${pad(d.getMinutes())}`;
  const prefix = auto ? 'yxoria-auto-backup-' : 'yxoria-backup-';
  return `${prefix}${date}-${time}.zip`;
}

interface BackupData {
  meta: {
    date: string;
    version: string;
    counts: Record<string, number>;
  };
  [key: string]: unknown;
}

async function collectBackupData(): Promise<BackupData> {
  const tables = [
    'user', 'dashboardPreference', 'userPreference', 'schoolYear', 'class', 'student',
    'studentContact', 'studentSupport', 'classPlan', 'schedule', 'scheduleException',
    'journal', 'observation', 'absence', 'homework', 'homeworkOverride',
    'homeworkFicheOptions', 'homeworkStudentWeek', 'tracking', 'evaluation', 'grade',
    'perObjective', 'compensation', 'share', 'shareClass', 'shareModule',
    'studentArchive', 'studentDocument', 'reminder',
  ];
  const results: Record<string, unknown[]> = {};
  for (const t of tables) {
    results[t] = await (prisma as any)[t].findMany();
  }
  const meta = {
    date: new Date().toISOString(),
    version: '1.0.0',
    counts: {
      users: results.user.length,
      classes: results.class.length,
      students: results.student.length,
      observations: results.observation.length,
      absences: results.absence.length,
      evaluations: results.evaluation.length,
      journals: results.journal.length,
      schedules: results.schedule.length,
      reminders: results.reminder.length,
      archives: results.studentArchive.length,
    },
  };
  // Map Prisma model names to the data.json keys expected by restore
  return {
    meta,
    users: results.user,
    dashboardPreferences: results.dashboardPreference,
    userPreferences: results.userPreference,
    schoolYears: results.schoolYear,
    classes: results.class,
    students: results.student,
    studentContacts: results.studentContact,
    studentSupports: results.studentSupport,
    classPlans: results.classPlan,
    schedules: results.schedule,
    scheduleExceptions: results.scheduleException,
    journals: results.journal,
    observations: results.observation,
    absences: results.absence,
    homeworks: results.homework,
    homeworkOverrides: results.homeworkOverride,
    homeworkFicheOptions: results.homeworkFicheOptions,
    homeworkStudentWeeks: results.homeworkStudentWeek,
    trackings: results.tracking,
    evaluations: results.evaluation,
    grades: results.grade,
    perObjectives: results.perObjective,
    compensations: results.compensation,
    shares: results.share,
    shareClasses: results.shareClass,
    shareModules: results.shareModule,
    studentArchives: results.studentArchive,
    studentDocuments: results.studentDocument,
    reminders: results.reminder,
  } as BackupData;
}

export async function runBackupNow(auto = false): Promise<{ filename: string; path: string; meta: unknown }> {
  const data = await collectBackupData();
  const zip = new AdmZip();
  zip.addFile('manifest.json', Buffer.from(JSON.stringify(data.meta, null, 2), 'utf8'));
  zip.addFile('data.json', Buffer.from(JSON.stringify(data, null, 2), 'utf8'));

  ensureBackupDir();
  const filename = formatBackupFilename(new Date(), auto);
  const filepath = path.join(BACKUP_DIR, filename);
  zip.writeZip(filepath);

  if (auto) {
    pruneOldBackups();
  }

  return { filename, path: filepath, meta: data.meta };
}

function pruneOldBackups(): void {
  const config = getAutoBackupConfig();
  const backups = listBackups().filter((b) => b.auto);
  if (backups.length <= config.maxKeep) return;
  const toDelete = backups.slice(config.maxKeep);
  for (const b of toDelete) {
    deleteBackup(b.filename);
  }
}

// Scheduler — checks every 10 minutes if it's time to run
let schedulerTimer: NodeJS.Timeout | null = null;
let lastRunDate: string | null = null;

export function startAutoBackupScheduler(): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(async () => {
    const config = getAutoBackupConfig();
    if (config.frequency === 'disabled' || !config.enabled) return;
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    // Only run once per day, at/after the configured time
    if (lastRunDate === today) return;
    if (currentTime < config.time) return;

    // For weekly, only run on Sundays
    if (config.frequency === 'weekly' && now.getDay() !== 0) return;

    try {
      await runBackupNow(true);
      lastRunDate = today;
      console.log(`[AUTO-BACKUP] Sauvegarde automatique créée à ${currentTime}`);
    } catch (err) {
      console.error('[AUTO-BACKUP] Erreur:', err);
    }
  }, 10 * 60 * 1000); // 10 minutes
}
