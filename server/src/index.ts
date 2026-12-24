import express from 'express';
import cors from 'cors';
import './lib/env.js';
import path from 'path';
import fs from 'fs';
import authRoutes from './routes/auth.js';
import classRoutes from './routes/classes.js';
import studentRoutes from './routes/students.js';
import studentContactRoutes from './routes/student-contacts.js';
import studentSupportRoutes from './routes/student-supports.js';
import planRoutes from './routes/plans.js';
import scheduleRoutes from './routes/schedules.js';
import journalRoutes from './routes/journal.js';
import schoolYearRoutes from './routes/school-years.js';
import observationRoutes from './routes/observations.js';
import absenceRoutes from './routes/absences.js';
import homeworkRoutes from './routes/homework.js';
import homeworkOverrideRoutes from './routes/homework-overrides.js';
import homeworkOptionsRoutes from './routes/homework-options.js';
import homeworkStudentWeekRoutes from './routes/homework-student-week.js';
import trackingRoutes from './routes/tracking.js';
import scheduleExceptionRoutes from './routes/schedule-exceptions.js';
import evaluationRoutes from './routes/evaluations.js';
import compensationRoutes from './routes/compensations.js';
import dashboardPreferenceRoutes from './routes/dashboard-preferences.js';
import perObjectiveRoutes from './routes/per-objectives.js';
import shareRoutes from './routes/shares.js';
import passationRoutes from './routes/passation.js';
import reminderRoutes from './routes/reminders.js';
import todoRoutes from './routes/todos.js';
import carnetRoutes from './routes/carnet.js';
import daySummaryRoutes from './routes/day-summaries.js';
import interviewRoutes from './routes/interviews.js';
import interviewCommentRoutes from './routes/interview-comments.js';
import backupRoutes from './routes/backup.js';
import userPreferenceRoutes from './routes/user-preferences.js';
import userAliasRoutes from './routes/user-aliases.js';
import replacementReportRoutes from './routes/replacement-reports.js';
import userBackupRoutes from './routes/user-backup.js';
import studentCapabilityRoutes from './routes/student-capabilities.js';
import behaviorReportRoutes from './routes/behavior-reports.js';
import notificationRoutes from './routes/notifications.js';
import collaborationNotificationRoutes from './routes/collaboration-notifications.js';
import schoolInfoRoutes from './routes/school-info.js';
import replacementSnapshotRoutes from './routes/replacement-snapshots.js';
import prisma from './lib/prisma.js';
import { startAutoBackupScheduler } from './lib/backup-scheduler.js';
import { startUserAutoBackupScheduler } from './lib/user-backup-scheduler.js';

// .env is loaded by ./lib/env.js (imported above) before any module reads process.env.
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'yxoria-plan-server' });
});

app.use('/api/auth', authRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/student-contacts', studentContactRoutes);
app.use('/api/student-supports', studentSupportRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/school-years', schoolYearRoutes);
app.use('/api/observations', observationRoutes);
app.use('/api/absences', absenceRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/homework-overrides', homeworkOverrideRoutes);
app.use('/api/homework-options', homeworkOptionsRoutes);
app.use('/api/homework-student-week', homeworkStudentWeekRoutes);
app.use('/api/tracking', trackingRoutes);
app.use('/api/schedule-exceptions', scheduleExceptionRoutes);
app.use('/api/evaluations', evaluationRoutes);
app.use('/api/compensations', compensationRoutes);
app.use('/api/dashboard-preferences', dashboardPreferenceRoutes);
app.use('/api/per-objectives', perObjectiveRoutes);
app.use('/api/shares', shareRoutes);
app.use('/api/passation', passationRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/todos', todoRoutes);
app.use('/api/carnet', carnetRoutes);
app.use('/api/day-summaries', daySummaryRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/interview-comments', interviewCommentRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/user-preferences', userPreferenceRoutes);
app.use('/api/user-aliases', userAliasRoutes);
app.use('/api/replacement-reports', replacementReportRoutes);
app.use('/api/user-backup', userBackupRoutes);
app.use('/api/student-capabilities', studentCapabilityRoutes);
app.use('/api/behavior-reports', behaviorReportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/collaboration-notifications', collaborationNotificationRoutes);
app.use('/api/school-info', schoolInfoRoutes);
app.use('/api/replacement-snapshots', replacementSnapshotRoutes);

// Serve React static files in production (single-service deploy)
if (isProduction) {
  const clientDist = path.resolve(process.cwd(), 'client/dist');
  const clientDistAlt = path.resolve(process.cwd(), '../client/dist');
  const distDir = fs.existsSync(clientDist) ? clientDist : clientDistAlt;
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    // SPA fallback: non-API routes return index.html so client-side routing works
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
    console.log(`[STATIC] Servant les fichiers du client depuis ${distDir}`);
  } else {
    console.warn(`[STATIC] client/dist introuvable (${distDir}). Le client React ne sera pas servi.`);
    console.warn('[STATIC] Construisez le client avec `npm run build` avant de démarrer en production.');
  }
}

app.listen(PORT, async () => {
  console.log(`Server running on http://localhost:${PORT}`);

  // Seed admin accounts ONLY in non-production (dev convenience)
  if (!isProduction) {
    try {
      const bcrypt = (await import('bcryptjs')).default;
      const SALT_ROUNDS = 10;
      const adminAccounts = [
        { firstname: 'Maxpad', lastname: 'Officiel', email: 'maxpad7.officiel@gmail.com', password: 'admin123' },
        { firstname: 'Maxime', lastname: 'Ding', email: 'maxime.ding@edufr.ch', password: 'Admin2024!' },
      ];
      for (const acc of adminAccounts) {
        const existing = await (prisma as any).user.findUnique({ where: { email: acc.email } });
        if (existing) {
          console.log(`[SEED] Admin compte déjà existant: ${acc.email} (ID=${existing.id})`);
          continue;
        }
        const passwordHash = bcrypt.hashSync(acc.password, SALT_ROUNDS);
        const user = await (prisma as any).user.create({
          data: {
            firstname: acc.firstname,
            lastname: acc.lastname,
            email: acc.email,
            password_hash: passwordHash,
            role: 'admin',
            is_active: true,
          },
        });
        console.log(`[SEED] Admin compte créé: ${acc.email} (ID=${user.id})`);
      }
    } catch (err) {
      console.error('[SEED] Erreur lors de la création du compte admin:', err);
    }
  }

  // Start auto-backup scheduler
  startAutoBackupScheduler();
  startUserAutoBackupScheduler();
  console.log('[BACKUP] Planificateur de sauvegarde automatique démarré');
});
