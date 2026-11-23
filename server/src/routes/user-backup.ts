import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

// YX-BACKUP-02: export JSON des données de l'utilisateur connecté (lecture seule).
router.get('/export', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = (req.user as any)?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Non authentifié' });
    }

    const p = prisma as any;

    const user = await p.user.findUnique({
      where: { id: userId },
      select: { id: true, firstname: true, lastname: true, email: true },
    });
    if (!user) {
      return res.status(404).json({ error: 'Utilisateur introuvable' });
    }

    // Modèles rattachés directement à l'utilisateur
    const [
      schoolYears, classes, studentContacts, studentSupports, schedules,
      scheduleExceptions, journals, observations, absences, homeworks,
      homeworkOverrides, homeworkFicheOptions, homeworkStudentWeeks, trackings,
      evaluations, perObjectives, compensations, studentArchives, studentDocuments,
      reminders, userPreferences, todoTasks, carnetNotes, daySummaries,
      classTeamMembers, interviews, interviewComments, replacementReports,
      dashboardPreferences,
    ] = await Promise.all([
      p.schoolYear.findMany({ where: { user_id: userId } }),
      p.class.findMany({ where: { user_id: userId } }),
      p.studentContact.findMany({ where: { user_id: userId } }),
      p.studentSupport.findMany({ where: { user_id: userId } }),
      p.schedule.findMany({ where: { user_id: userId } }),
      p.scheduleException.findMany({ where: { user_id: userId } }),
      p.journal.findMany({ where: { user_id: userId } }),
      p.observation.findMany({ where: { user_id: userId } }),
      p.absence.findMany({ where: { user_id: userId } }),
      p.homework.findMany({ where: { user_id: userId } }),
      p.homeworkOverride.findMany({ where: { user_id: userId } }),
      p.homeworkFicheOptions.findMany({ where: { user_id: userId } }),
      p.homeworkStudentWeek.findMany({ where: { user_id: userId } }),
      p.tracking.findMany({ where: { user_id: userId } }),
      p.evaluation.findMany({ where: { user_id: userId } }),
      p.perObjective.findMany({ where: { user_id: userId } }),
      p.compensation.findMany({ where: { user_id: userId } }),
      p.studentArchive.findMany({ where: { user_id: userId } }),
      p.studentDocument.findMany({ where: { user_id: userId } }),
      p.reminder.findMany({ where: { user_id: userId } }),
      p.userPreference.findMany({ where: { user_id: userId } }),
      p.todoTask.findMany({ where: { user_id: userId } }),
      p.carnetNote.findMany({ where: { user_id: userId } }),
      p.daySummary.findMany({ where: { user_id: userId } }),
      p.classTeamMember.findMany({ where: { user_id: userId } }),
      p.interview.findMany({ where: { user_id: userId } }),
      p.interviewComment.findMany({ where: { user_id: userId } }),
      p.replacementReport.findMany({ where: { owner_user_id: userId } }),
      p.dashboardPreference.findMany({ where: { user_id: userId } }),
    ]);

    // Modèles sans user_id : filtrés via le parent
    const classIds = new Set(classes.map((c: any) => c.id));
    const students = await p.student.findMany({
      where: { class_id: { in: [...classIds] } },
    });
    const studentIds = new Set(students.map((s: any) => s.id));

    const classPlans = (await p.classPlan.findMany({
      where: { class_id: { in: [...classIds] } },
    })) as any[];
    const grades = (await p.grade.findMany({
      where: { student_id: { in: [...studentIds] } },
    })) as any[];

    // Sécurité : ne garder que les lignes dont le parent appartient bien à l'utilisateur
    const safeClassPlans = classPlans.filter((cp) => classIds.has(cp.class_id));
    const safeGrades = grades.filter((g) => studentIds.has(g.student_id));

    const data: Record<string, unknown[]> = {
      school_years: schoolYears,
      classes,
      students,
      student_contacts: studentContacts,
      student_supports: studentSupports,
      class_plans: safeClassPlans,
      schedules,
      schedule_exceptions: scheduleExceptions,
      journals,
      homeworks,
      homework_overrides: homeworkOverrides,
      homework_fiche_options: homeworkFicheOptions,
      homework_student_weeks: homeworkStudentWeeks,
      observations,
      absences,
      trackings,
      evaluations,
      grades: safeGrades,
      compensations,
      per_objectives: perObjectives,
      student_archives: studentArchives,
      student_documents: studentDocuments,
      interviews,
      interview_comments: interviewComments,
      carnet_notes: carnetNotes,
      day_summaries: daySummaries,
      reminders,
      todo_tasks: todoTasks,
      replacement_reports: replacementReports,
      class_team_members: classTeamMembers,
      user_preferences: userPreferences,
      dashboard_preferences: dashboardPreferences,
    };

    const counts: Record<string, number> = {};
    for (const [key, rows] of Object.entries(data)) {
      counts[key] = Array.isArray(rows) ? rows.length : 0;
    }

    const payload = {
      yxoria_backup_version: 1,
      created_at: new Date().toISOString(),
      app: 'Yxoria Plan',
      user,
      data,
      counts,
    };

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}`;
    const filename = `yxoria-backup-${stamp}.yxoria`;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`
    );
    return res.status(200).send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error('User backup export error:', err);
    return res.status(500).json({ error: 'Erreur lors de la création de la sauvegarde' });
  }
});

export default router;
