import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getAccessibleShares, hasSharedAccess } from '../lib/share-helpers.js';
import { aliasCanAccessClass, aliasFilterClassIds } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

// ─── Personal schedules (private to the teacher) ───

interface ScheduleBody {
  name?: string;
  slots?: unknown;
  class_id?: number | null;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schedules = await prisma.schedule.findMany({
      where: { user_id: req.user!.userId },
      orderBy: { created_at: 'desc' },
    });
    return res.json(schedules);
  } catch (err) {
    console.error('Get schedules error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const { name, slots } = req.body as ScheduleBody;
    if (!name) {
      return res.status(400).json({ error: 'Le nom est obligatoire' });
    }
    const schedule = await prisma.schedule.create({
      data: {
        user_id: req.user!.userId,
        class_id: null,
        name,
        slots: (slots ?? []) as never,
      },
    });
    return res.status(201).json(schedule);
  } catch (err) {
    console.error('Create schedule error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.schedule.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Horaire introuvable' });
    if (existing.user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const { name, slots } = req.body as ScheduleBody;
    const updated = await prisma.schedule.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(slots !== undefined && { slots: slots as never }),
      },
    });
    return res.json(updated);
  } catch (err) {
    console.error('Update schedule error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.schedule.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Horaire introuvable' });
    if (existing.user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await prisma.schedule.delete({ where: { id } });
    return res.json({ message: 'Horaire supprimé avec succès' });
  } catch (err) {
    console.error('Delete schedule error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ─── Class schedules (belong to a class, shared with co-teachers) ───

router.get('/class/:classId', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = parseInt(req.params.classId, 10);
    if (isNaN(classId)) return res.status(400).json({ error: 'ID invalide' });

    const cls = await (prisma as any).class.findUnique({ where: { id: classId } });
    if (!cls) return res.status(404).json({ error: 'Classe introuvable' });

    const isOwner = cls.user_id === req.user!.userId;
    const hasAccess = isOwner || await hasSharedAccess(req.user!.userId, classId, 'read');
    if (!hasAccess || !aliasCanAccessClass(req.aliasAccess ?? null, classId)) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

const schedules = await prisma.schedule.findMany({
  where: { class_id: classId }
});

const classSchedule = schedules[0] ?? null;
    return res.json(classSchedule);
  } catch (err) {
    console.error('Get class schedule error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.get('/class', async (req: AuthedRequest, res: Response) => {
  try {
    // YX-JOURNAL : isolation par année scolaire via school_year_id des classes
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;

    // Return class schedules for all classes the user owns or has access to
    const ownClasses = await (prisma as any).class.findMany({
      where: {
        user_id: req.user!.userId,
        ...(schoolYearId !== undefined && !isNaN(schoolYearId) ? { school_year_id: schoolYearId } : {}),
      },
    });
    const shares = await getAccessibleShares(req.user!.userId, isNaN(schoolYearId!) ? undefined : schoolYearId);
    const sharedClassIds = new Set<number>();
    for (const s of shares) for (const cid of s.class_ids) sharedClassIds.add(cid);

    const allClassIds = new Set<number>(aliasFilterClassIds(req.aliasAccess ?? null, ownClasses.map((c: { id: number }) => c.id)));
    for (const cid of sharedClassIds) allClassIds.add(cid);

    if (allClassIds.size === 0) return res.json([]);

const classSchedules = await prisma.schedule.findMany({
      where: { class_id: { in: Array.from(allClassIds) } },
    });
    return res.json(classSchedules);
  } catch (err) {
    console.error('Get all class schedules error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/class/:classId', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = parseInt(req.params.classId, 10);
    if (isNaN(classId)) return res.status(400).json({ error: 'ID invalide' });

    const cls = await (prisma as any).class.findUnique({ where: { id: classId } });
    if (!cls) return res.status(404).json({ error: 'Classe introuvable' });

    const isOwner = cls.user_id === req.user!.userId;
    const canWrite = (isOwner || await hasSharedAccess(req.user!.userId, classId, 'write')) && aliasCanAccessClass(req.aliasAccess ?? null, classId);
    if (!canWrite) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const { slots } = req.body as { slots?: unknown };

const schedules = await prisma.schedule.findMany({
  where: { class_id: classId }
});

let classSchedule = schedules[0] ?? null;

if (!classSchedule) {
  classSchedule = await prisma.schedule.create({
    data: {
      user_id: req.user!.userId,
      class_id: classId,
      name: `Classe ${classId}`,
      slots: (slots ?? []) as never,
    },
  });
} else {
  classSchedule = await prisma.schedule.update({
    where: { id: classSchedule.id },
    data: {
      slots: (slots ?? []) as never,
    },
  });
}

return res.json(classSchedule);
  } catch (err) {
    console.error('Update class schedule error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
