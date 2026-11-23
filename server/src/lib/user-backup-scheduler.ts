import path from 'path';
import fs from 'fs';
import prisma from './prisma.js';
import { buildUserBackupPayload, buildFilenameAndJson, USER_AUTO_PREFIX } from '../routes/user-backup.js';

// YX-BACKUP-04 : sauvegarde automatique quotidienne par utilisateur (.yxoria).
// Indépendante du planificateur admin (.zip) : ne touche ni les sauvegardes
// manuelles, ni les fichiers zip de l'admin.

let timer: NodeJS.Timeout | null = null;
const runningUsers = new Set<number>();

async function runForUser(p: any, userId: number, pref: any): Promise<void> {
  const prefValue = pref.backup_pref ?? {};
  let filename: string | null = null;
  let status: 'success' | 'failed' = 'failed';

  try {
    const payload = await buildUserBackupPayload(p, userId);
    const built = buildFilenameAndJson(payload, `${USER_AUTO_PREFIX}u${userId}-`);
    filename = built.filename;

    const backupDir = path.resolve(process.cwd(), 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    fs.writeFileSync(path.join(backupDir, built.filename), built.json, 'utf8');

    // Conservation : uniquement la dernière sauvegarde automatique de ce compte
    const prefix = `${USER_AUTO_PREFIX}u${userId}-`;
    for (const f of fs.readdirSync(backupDir)) {
      if (f.startsWith(prefix) && f !== built.filename) {
        fs.unlinkSync(path.join(backupDir, f));
      }
    }
    status = 'success';
    console.log(`[USER-AUTO-BACKUP] Sauvegarde créée pour l'utilisateur ${userId} : ${built.filename}`);
  } catch (err) {
    console.error(`[USER-AUTO-BACKUP] Échec pour l'utilisateur ${userId}:`, err);
  }

  // Historique minimal persisté dans backup_pref
  const nextPref = {
    ...prefValue,
    autoEnabled: prefValue.autoEnabled ?? false,
    autoTime: prefValue.autoTime ?? '22:00',
    lastBackupAt: prefValue.lastBackupAt ?? null,
    lastAutoBackup: { at: new Date().toISOString(), status, filename },
  };
  await p.userPreference.update({ where: { user_id: userId }, data: { backup_pref: nextPref } });
}

export function startUserAutoBackupScheduler(): void {
  if (timer) return;
  timer = setInterval(async () => {
    const p = prisma as any;
    let prefs: any[];
    try {
      prefs = await p.userPreference.findMany();
    } catch (err) {
      console.error('[USER-AUTO-BACKUP] Lecture des préférences impossible:', err);
      return;
    }

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    for (const pref of prefs) {
      const bp = pref.backup_pref;
      if (!bp?.autoEnabled) continue;
      const targetTime = bp.autoTime || '22:00';
      if (currentTime < targetTime) continue;

      // Une seule exécution par jour : on regarde le dernier statut enregistré
      const last = bp.lastAutoBackup;
      if (last?.at && last.at.slice(0, 10) === today) continue;

      if (runningUsers.has(pref.user_id)) continue;
      runningUsers.add(pref.user_id);
      try {
        await runForUser(p, pref.user_id, pref);
      } finally {
        runningUsers.delete(pref.user_id);
      }
    }
  }, 10 * 60 * 1000); // 10 minutes
}
