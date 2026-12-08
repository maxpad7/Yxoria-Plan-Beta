import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { hasSharedAccess, getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface HomeworkBody {
  school_year_id?: number | null;
  class_id?: number | null;
  week_start?: string;
  day_of_week?: string;
  discipline?: string;
  custom_discipline?: string;
  content?: string;
  homework_type?: string;
  bg_color?: string;
  border_color?: string;
  teacher_notes?: string;
  differentiations?: unknown;
  tracking?: unknown;
  carried_over?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const weekStart = req.query.week_start as string | undefined;

    // YP-78A : lecture collaborative — toutes les données des classes visibles,
    // quel que soit leur créateur. Les lignes sans classe (class_id = null)
    // restent individuelles.
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, schoolYearId, req.aliasAccess ?? null);

    if (visibleClassIds.length > 0) {
      const classWhere: Record<string, unknown> = { class_id: { in: visibleClassIds } };
      if (classId !== undefined) classWhere.class_id = classId;
      if (weekStart) classWhere.week_start = weekStart;

      const [classHomeworks, personalHomeworks] = await Promise.all([
        prisma.homework.findMany({ where: classWhere as any, orderBy: { week_start: 'asc' } }),
        prisma.homework.findMany({
          where: {
            user_id: req.user!.userId,
            class_id: null,
            ...(schoolYearId !== undefined && { school_year_id: schoolYearId }),
            ...(weekStart && { week_start: weekStart }),
          } as any,
          orderBy: { week_start: 'asc' },
        }),
      ]);
      return res.json([...classHomeworks, ...personalHomeworks]);
    }

    // Aucune classe visible : uniquement les lignes personnelles (class_id = null).
    const personalOnly = await prisma.homework.findMany({
      where: {
        user_id: req.user!.userId,
        class_id: null,
        ...(schoolYearId !== undefined && { school_year_id: schoolYearId }),
        ...(weekStart && { week_start: weekStart }),
      } as any,
      orderBy: { week_start: 'asc' },
    });
    return res.json(personalOnly);
  } catch (err) {
    console.error('Get homework error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as HomeworkBody;

    if (!aliasCanAccessClass(req.aliasAccess ?? null, body.class_id ?? null)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }

    if (!body.week_start || !body.day_of_week) {
      return res.status(400).json({ error: 'Semaine et jour sont obligatoires' });
    }

    // YP-86C : créer dans une classe (la sienne ou partagée) exige la permission write
    if (body.class_id != null && !(await canManageClassRecord(req.user!.userId, body.class_id, req.user!.userId, 'write'))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const homework = await prisma.homework.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        class_id: body.class_id ?? null,
        week_start: body.week_start,
        day_of_week: body.day_of_week,
        discipline: body.discipline ?? '',
        custom_discipline: body.custom_discipline ?? '',
        content: body.content ?? '',
        homework_type: body.homework_type ?? 'written',
        bg_color: body.bg_color ?? '#dbeafe',
        border_color: body.border_color ?? '#3b82f6',
        teacher_notes: body.teacher_notes ?? '',
        differentiations: (body.differentiations ?? []) as never,
        tracking: (body.tracking ?? []) as never,
        carried_over: body.carried_over ?? false,
      },
    });

    return res.status(201).json(homework);
  } catch (err) {
    console.error('Create homework error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.homework.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Devoir introuvable' });
    const canEdit = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)
      && aliasCanAccessClass(req.aliasAccess ?? null, (req.body as HomeworkBody).class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as HomeworkBody;

    const updated = await prisma.homework.update({
      where: { id },
      data: {
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.week_start !== undefined && { week_start: body.week_start }),
        ...(body.day_of_week !== undefined && { day_of_week: body.day_of_week }),
        ...(body.discipline !== undefined && { discipline: body.discipline }),
        ...(body.custom_discipline !== undefined && { custom_discipline: body.custom_discipline }),
        ...(body.content !== undefined && { content: body.content }),
        ...(body.homework_type !== undefined && { homework_type: body.homework_type }),
        ...(body.bg_color !== undefined && { bg_color: body.bg_color }),
        ...(body.border_color !== undefined && { border_color: body.border_color }),
        ...(body.teacher_notes !== undefined && { teacher_notes: body.teacher_notes }),
        ...(body.differentiations !== undefined && { differentiations: body.differentiations as never }),
        ...(body.tracking !== undefined && { tracking: body.tracking as never }),
        ...(body.carried_over !== undefined && { carried_over: body.carried_over }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update homework error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.homework.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Devoir introuvable' });
    const canEdit = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.homework.delete({ where: { id } });
    return res.json({ message: 'Devoir supprimé avec succès' });
  } catch (err) {
    console.error('Delete homework error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.get('/missing/list', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const excludeWeek = req.query.exclude_week as string | undefined;

    if (!classId || !schoolYearId || !studentId) {
      return res.status(400).json({ error: 'class_id, school_year_id et student_id sont obligatoires' });
    }

    if (!aliasCanAccessClass(req.aliasAccess ?? null, classId)) {
      return res.json([]);
    }

    // YP-78A : accès lecture à la classe (propriétaire ou partage), quel que
    // soit le créateur de la ligne.
    const ownClass = await prisma.class.findUnique({ where: { id: classId } });
    const isOwnClass = ownClass?.user_id === req.user!.userId;
    if (!isOwnClass && !(await hasSharedAccess(req.user!.userId, classId, 'read'))) {
      return res.json([]);
    }

    const where: { class_id: number; school_year_id: number; week_start?: { lt: string } } = {
      class_id: classId,
      school_year_id: schoolYearId,
    };
    if (excludeWeek) where.week_start = { lt: excludeWeek };

    const allHomeworks = await prisma.homework.findMany({
      where,
      orderBy: { week_start: 'desc' },
    });

    const missing: Array<{
      id: number;
      discipline: string;
      custom_discipline: string;
      content: string;
      week_start: string;
      day_of_week: string;
      homework_type: string;
    }> = [];

    for (const hw of allHomeworks) {
      const trackingArr = Array.isArray(hw.tracking) ? (hw.tracking as Array<{ student_id: number; status: string }>) : [];
      const studentEntry = trackingArr.find((t) => t.student_id === studentId);
      const status = studentEntry?.status;

      // Missing = explicitly "not_done" OR no tracking entry at all (never turned in)
      if (status === 'not_done' || status === undefined) {
        missing.push({
          id: hw.id,
          discipline: hw.discipline,
          custom_discipline: (hw as unknown as { custom_discipline?: string }).custom_discipline ?? '',
          content: hw.content,
          week_start: hw.week_start,
          day_of_week: hw.day_of_week,
          homework_type: hw.homework_type,
        });
      }
    }

    return res.json(missing);
  } catch (err) {
    console.error('Get missing homeworks error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
