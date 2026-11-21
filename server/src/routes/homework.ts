import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getAccessibleShares, hasSharedAccess } from '../lib/share-helpers.js';
import { aliasCanAccessClass, aliasFilterClassIds } from '../lib/alias-access.js';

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

    const where: {
      user_id: number;
      school_year_id?: number;
      class_id?: number;
      week_start?: string;
    } = { user_id: req.user!.userId };

    if (schoolYearId !== undefined) where.school_year_id = schoolYearId;
    if (classId !== undefined) where.class_id = classId;
    if (weekStart) where.week_start = weekStart;

    const ownHomeworks = await prisma.homework.findMany({
      where,
      orderBy: { week_start: 'asc' },
    });
    // YP-37 Phase 3 : les devoirs d'une classe non autorisée sont masqués pour l'Alias.
    const homeworks = ownHomeworks.filter((h: any) => aliasCanAccessClass(req.aliasAccess ?? null, h.class_id));

    // Shared homeworks from other teachers
    const shares = await getAccessibleShares(req.user!.userId, schoolYearId ?? undefined);
    let sharedHw: typeof homeworks = [];
    if (shares.length > 0) {
      const ownerShare = new Map<number, number[]>();
      for (const s of shares) { const arr = ownerShare.get(s.owner_user_id) ?? []; arr.push(...s.class_ids); ownerShare.set(s.owner_user_id, arr); }
      for (const [ownerId, clsIds] of ownerShare) {
        const hwWhere: Record<string, unknown> = { user_id: ownerId };
        if (classId !== undefined) hwWhere.class_id = classId;
        if (weekStart) hwWhere.week_start = weekStart;
        const items = await prisma.homework.findMany({ where: hwWhere as any, orderBy: { week_start: 'asc' } });
        sharedHw.push(...(items as any[]).filter((h: any) => h.class_id !== null && clsIds.includes(h.class_id)));
      }
    }
    const ownIds = new Set(homeworks.map((h: any) => h.id));
    const merged = [...homeworks, ...sharedHw.filter((h: any) => !ownIds.has(h.id))];

    return res.json(merged);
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
    const canEdit = (existing.user_id === req.user!.userId || (existing.class_id !== null && await hasSharedAccess(req.user!.userId, existing.class_id, 'write')))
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
    const canEdit = (existing.user_id === req.user!.userId || (existing.class_id !== null && await hasSharedAccess(req.user!.userId, existing.class_id, 'write')))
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

    const where: { user_id: number; class_id: number; school_year_id: number; week_start?: { lt: string } } = {
      user_id: req.user!.userId,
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
