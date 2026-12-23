import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import fs from 'fs';
import path from 'path';

const router = Router();

router.use(authMiddleware);

// YP-96 : les sauvegardes utilisateur opèrent sur le périmètre du propriétaire
// (req.user.userId = ID du compte principal, jamais celui de l'Alias).
// Sans cette garde, un Alias peut exporter l'intégralité des données du
// propriétaire et un Alias non lecture seule peut les restaurer (destructif).
router.use((req, res, next) => {
  if ((req as AuthedRequest).aliasAccess) {
    return res.status(403).json({ error: 'Action réservée au compte principal' });
  }
  next();
});

// Préfixe des sauvegardes automatiques par utilisateur (YX-BACKUP-04).
export const USER_AUTO_PREFIX = 'yxoria-auto-backup-u';

// Sections exportées par YX-BACKUP-02, dans l'ordre des clés de data.
const USER_SCOPED_TABLES = [
  ['school_years', 'schoolYear'],
  ['classes', 'class'],
  ['student_contacts', 'studentContact'],
  ['student_supports', 'studentSupport'],
  ['schedules', 'schedule'],
  ['schedule_exceptions', 'scheduleException'],
  ['journals', 'journal'],
  ['observations', 'observation'],
  ['absences', 'absence'],
  ['homeworks', 'homework'],
  ['homework_overrides', 'homeworkOverride'],
  ['homework_fiche_options', 'homeworkFicheOptions'],
  ['homework_student_weeks', 'homeworkStudentWeek'],
  ['trackings', 'tracking'],
  ['evaluations', 'evaluation'],
  ['compensations', 'compensation'],
  ['per_objectives', 'perObjective'],
  ['student_archives', 'studentArchive'],
  ['student_documents', 'studentDocument'],
  ['interviews', 'interview'],
  ['interview_comments', 'interviewComment'],
  ['student_capability_reports', 'studentCapabilityReport'],
  ['carnet_notes', 'carnetNote'],
  ['day_summaries', 'daySummary'],
  ['reminders', 'reminder'],
  ['todo_tasks', 'todoTask'],
  ['class_team_members', 'classTeamMember'],
  ['user_preferences', 'userPreference'],
  ['dashboard_preferences', 'dashboardPreference'],
] as const;

// Tables sans user_id, filtrées par le parent.
const CHILD_TABLES = [
  { key: 'students', model: 'student', parent: 'class_id', parentsKey: 'classes' },
  { key: 'class_plans', model: 'classPlan', parent: 'class_id', parentsKey: 'classes' },
  { key: 'grades', model: 'grade', parent: 'student_id', parentsKey: 'students' },
  { key: 'replacement_reports', model: 'replacementReport', parent: 'owner_user_id', parentsKey: null },
] as const;

export async function buildUserBackupPayload(p: any, userId: number) {
  const user = await p.user.findUnique({
    where: { id: userId },
    select: { id: true, firstname: true, lastname: true, email: true },
  });
  if (!user) throw new Error('Utilisateur introuvable');

  const data: Record<string, unknown[]> = {};

  for (const [key, model] of USER_SCOPED_TABLES) {
    data[key] = await p[model].findMany({ where: { user_id: userId } });
  }

  const classRows = data.classes as any[];
  const classIds = classRows.map((c) => c.id);
  data.students = classIds.length
    ? await p.student.findMany({ where: { class_id: { in: classIds } } })
    : [];
  const studentRows = data.students as any[];
  const studentIds = studentRows.map((s) => s.id);

  data.class_plans = classIds.length
    ? (await p.classPlan.findMany({ where: { class_id: { in: classIds } } })).filter(
        (row: any) => classIds.includes(row.class_id)
      )
    : [];
  data.grades = studentIds.length
    ? (await p.grade.findMany({ where: { student_id: { in: studentIds } } })).filter(
        (row: any) => studentIds.includes(row.student_id)
      )
    : [];
  data.replacement_reports = await p.replacementReport.findMany({ where: { owner_user_id: userId } });

  return {
    yxoria_backup_version: 1,
    created_at: new Date().toISOString(),
    app: 'Yxoria Plan',
    user,
    data,
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
  };
}

export function buildFilenameAndJson(payload: object, prefix = 'yxoria-backup') {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}`;
  const json = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  const filename = `${prefix}-${stamp}.yxoria`;
  return { filename, json };
}

type ParseOk = { ok: true; payload: YxoriaPayload };
type ParseErr = { ok: false; error: string };
type YxoriaPayload = {
  yxoria_backup_version: number;
  created_at: string;
  data: Record<string, unknown[]>;
};

function parseYxoriaFile(buffer: Buffer): ParseOk | ParseErr {
  let json: any;
  try {
    json = JSON.parse(buffer.toString('utf8'));
  } catch {
    return { ok: false, error: 'Fichier corrompu ou invalide (JSON illisible)' };
  }

  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return { ok: false, error: 'Format invalide : ce fichier n\'est pas une sauvegarde Yxoria' };
  }
  if (json.yxoria_backup_version !== 1) {
    return {
      ok: false,
      error: json.yxoria_backup_version
        ? `Version incompatible : ${json.yxoria_backup_version} (requise 1)`
        : 'Version de sauvegarde absente ou invalide',
    };
  }
  if (!json.created_at || typeof json.created_at !== 'string') {
    return { ok: false, error: 'Date de création absente du fichier' };
  }
  if (!json.data || typeof json.data !== 'object' || Array.isArray(json.data)) {
    return { ok: false, error: 'Section de données absente du fichier' };
  }
  for (const key of Object.keys(json.data)) {
    if (!Array.isArray(json.data[key])) {
      return { ok: false, error: `Section de données invalide : ${key}` };
    }
  }
  return { ok: true, payload: json as YxoriaPayload };
}

function summarize(payload: YxoriaPayload) {
  const d = payload.data;
  const count = (k: string) => (Array.isArray(d[k]) ? d[k].length : 0);
  return {
    version: payload.yxoria_backup_version,
    created_at: payload.created_at,
    counts: {
      classes: count('classes'),
      students: count('students'),
      observations: count('observations'),
      evaluations: count('evaluations'),
      trackings: count('trackings'),
      interviews: count('interviews'),
      capability_reports: count('student_capability_reports'),
    },
  };
}

// Ordre de suppression inverse des clés étrangères ; les deux tables sans
// user_id direct sont supprimées via le périmètre de l'utilisateur.
async function deleteUserScope(db: any, userId: number) {
  await db.replacementReport.deleteMany({ where: { owner_user_id: userId } });
  await db.grade.deleteMany({ where: { student: { class: { user_id: userId } } } });
  await db.classPlan.deleteMany({ where: { class: { user_id: userId } } });
  await db.student.deleteMany({ where: { class: { user_id: userId } } });
  await db.studentDocument.deleteMany({ where: { user_id: userId } });
  await db.studentArchive.deleteMany({ where: { user_id: userId } });
  await db.studentSupport.deleteMany({ where: { user_id: userId } });
  await db.studentCapabilityReport.deleteMany({ where: { user_id: userId } });
  await db.studentContact.deleteMany({ where: { user_id: userId } });
  await db.compensation.deleteMany({ where: { user_id: userId } });
  await db.perObjective.deleteMany({ where: { user_id: userId } });
  await db.evaluation.deleteMany({ where: { user_id: userId } });
  await db.tracking.deleteMany({ where: { user_id: userId } });
  await db.homeworkStudentWeek.deleteMany({ where: { user_id: userId } });
  await db.homeworkFicheOptions.deleteMany({ where: { user_id: userId } });
  await db.homeworkOverride.deleteMany({ where: { user_id: userId } });
  await db.homework.deleteMany({ where: { user_id: userId } });
  await db.absence.deleteMany({ where: { user_id: userId } });
  await db.observation.deleteMany({ where: { user_id: userId } });
  await db.journal.deleteMany({ where: { user_id: userId } });
  await db.scheduleException.deleteMany({ where: { user_id: userId } });
  await db.schedule.deleteMany({ where: { user_id: userId } });
  await db.classTeamMember.deleteMany({ where: { user_id: userId } });
  await db.interviewComment.deleteMany({ where: { user_id: userId } });
  await db.interview.deleteMany({ where: { user_id: userId } });
  await db.daySummary.deleteMany({ where: { user_id: userId } });
  await db.carnetNote.deleteMany({ where: { user_id: userId } });
  await db.reminder.deleteMany({ where: { user_id: userId } });
  await db.todoTask.deleteMany({ where: { user_id: userId } });
  await db.class.deleteMany({ where: { user_id: userId } });
  await db.schoolYear.deleteMany({ where: { user_id: userId } });
  await db.dashboardPreference.deleteMany({ where: { user_id: userId } });
  await db.userPreference.deleteMany({ where: { user_id: userId } });
}

// Ordre d'insertion respectant les clés étrangères.
async function insertUserScope(db: any, _userId: number, payload: YxoriaPayload) {
  const order = [
    'school_years', 'classes', 'students', 'student_capability_reports', 'student_contacts', 'student_supports',
    'class_plans', 'schedules', 'schedule_exceptions', 'journals', 'homeworks',
    'homework_overrides', 'homework_fiche_options', 'homework_student_weeks',
    'observations', 'absences', 'trackings', 'evaluations', 'grades',
    'compensations', 'per_objectives', 'student_archives', 'student_documents',
    'interviews', 'interview_comments', 'carnet_notes', 'day_summaries',
    'reminders', 'todo_tasks', 'replacement_reports', 'class_team_members',
    'user_preferences', 'dashboard_preferences',
  ];
  const modelByKey: Record<string, string> = {
    ...Object.fromEntries(USER_SCOPED_TABLES),
    students: 'student',
    class_plans: 'classPlan',
    grades: 'grade',
    replacement_reports: 'replacementReport',
  };
  for (const key of order) {
    const rows = (payload.data[key] as any[]) || [];
    for (const row of rows) {
      await db[modelByKey[key]].create({ data: row });
    }
  }
}

// YX-BACKUP-02 : export JSON des données de l'utilisateur connecté (lecture seule).
router.get('/export', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const payload = await buildUserBackupPayload(prisma as any, userId);
    const { filename, json } = buildFilenameAndJson(payload);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(json);
  } catch (err) {
    console.error('User backup export error:', err);
    return res.status(500).json({ error: 'Erreur lors de la création de la sauvegarde' });
  }
});

// YX-BACKUP-03 : analyse d'un fichier .yxoria (aucune écriture).
router.post('/analyze', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const { base64 } = req.body as { base64?: string };
    if (!base64) return res.status(400).json({ error: 'Aucun fichier fourni' });

    const parsed = parseYxoriaFile(Buffer.from(base64, 'base64'));
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    return res.json({ summary: summarize(parsed.payload) });
  } catch (err) {
    console.error('User backup analyze error:', err);
    return res.status(500).json({ error: 'Erreur lors de l\'analyse du fichier' });
  }
});

// YX-BACKUP-03 : restauration avec sauvegarde de sécurité préalable.
router.post('/restore', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: 'Non authentifié' });

    const { base64 } = req.body as { base64?: string };
    if (!base64) return res.status(400).json({ error: 'Aucun fichier fourni' });

    const parsed = parseYxoriaFile(Buffer.from(base64, 'base64'));
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const p = prisma as any;

    // Sauvegarde de sécurité avant toute modification
    const safetyPayload = await buildUserBackupPayload(p, userId);
    const { filename: safetyFilename, json: safetyJson } = buildFilenameAndJson(safetyPayload, 'backup-before-restore');
    const backupDir = path.resolve(process.cwd(), 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    fs.writeFileSync(path.join(backupDir, safetyFilename), safetyJson, 'utf8');

    // Restauration transactionnelle, périmètre limité à l'utilisateur
    await p.$transaction(async (tx: any) => {
      await deleteUserScope(tx, userId);
      await insertUserScope(tx, userId, parsed.payload);
    });

    return res.json({
      message: `Restauration réussie. Sauvegarde de sécurité : ${safetyFilename}`,
      safety_backup: safetyFilename,
      restored: summarize(parsed.payload),
    });
  } catch (err) {
    console.error('User backup restore error:', err);
    return res.status(500).json({ error: 'Erreur lors de la restauration' });
  }
});

export default router;
