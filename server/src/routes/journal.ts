import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { hasSharedAccess } from '../lib/share-helpers.js';
import { aliasCanAccessClass, aliasFilterClassIds } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

async function verifyClassScheduleAccess(classScheduleId: number, userId: number, write: boolean) {
  const classSchedule = await prisma.schedule.findUnique({ where: { id: classScheduleId } });
  if (!classSchedule) return null;

  const cls = await (prisma as any).class.findUnique({ where: { id: classSchedule.class_id } });
  if (!cls) return null;

  if (cls.user_id === userId) return classSchedule;
  if (await hasSharedAccess(userId, cls.id, write ? 'write' : 'read')) return classSchedule;
  return null;
}

// YP-37 Phase 3 : variante qui refuse les classes non autorisées pour l'Alias.
async function verifyClassScheduleAccessForAlias(classScheduleId: number, userId: number, write: boolean, aliasAccess: import('../lib/alias-access.js').AliasClassAccess | null) {
  const classSchedule = await verifyClassScheduleAccess(classScheduleId, userId, write);
  if (!classSchedule) return null;
  if (!aliasCanAccessClass(aliasAccess, classSchedule.class_id)) return null;
  return classSchedule;
}

interface JournalBody {
  class_schedule_id?: number;
  slot_id?: string;
  lesson_date?: string;
  status?: string;
  content?: unknown;
}

// GET /journal?class_schedule_id=X — list journals for a class schedule
// GET /journal (no params) — list all journals for all class schedules the user can access
router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const classScheduleId = req.query.class_schedule_id ? parseInt(req.query.class_schedule_id as string, 10) : undefined;
    const slotId = req.query.slot_id as string | undefined;
    const lessonDate = req.query.lesson_date as string | undefined;
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;

    if (classScheduleId !== undefined) {
      const classSchedule = await verifyClassScheduleAccessForAlias(classScheduleId, req.user!.userId, false, req.aliasAccess ?? null);
      if (!classSchedule) {
        return res.status(404).json({ error: 'Horaire de classe introuvable' });
      }
      const where: { schedule_id: number; slot_id?: string; lesson_date?: string } = {
  schedule_id: classScheduleId
};
      if (slotId) where.slot_id = slotId;
      if (lessonDate) where.lesson_date = lessonDate;

      const journals = await (prisma as any).journal.findMany({ where, orderBy: { created_at: 'desc' } });
      return res.json(journals);
    }

    // No specific class schedule — gather all class schedule IDs the user can access
    // YX-JOURNAL : isolation par année scolaire via school_year_id des classes
    const ownClasses = await (prisma as any).class.findMany({
      where: {
        user_id: req.user!.userId,
        ...(schoolYearId !== undefined && !isNaN(schoolYearId) ? { school_year_id: schoolYearId } : {}),
      },
      select: { id: true },
    });
    const ownClassIds = aliasFilterClassIds(req.aliasAccess ?? null, ownClasses.map((c: { id: number }) => c.id));

    const shares = await (prisma as any).share.findMany({
      where: {
        recipient_user_id: req.user!.userId,
        ...(schoolYearId !== undefined && !isNaN(schoolYearId)
          ? { target_school_year_id: schoolYearId }
          : { target_school_year_id: { not: null } }),
      },
    });
    const shareClassIds = new Set<number>();
    if (shares.length > 0) {
      const shareIds = shares.map((s: { id: number }) => s.id);
      const shareClasses = await (prisma as any).shareClass.findMany({ where: { share_id: { in: shareIds } } });
      for (const sc of shareClasses as { class_id: number }[]) shareClassIds.add(sc.class_id);
    }

    const allClassIds = [...ownClassIds, ...Array.from(shareClassIds)];
    const visibleClassIds = aliasFilterClassIds(req.aliasAccess ?? null, allClassIds);
    if (visibleClassIds.length === 0) return res.json([]);

  const classSchedules = await prisma.schedule.findMany({
  where: { class_id: { in: visibleClassIds } },
  select: { id: true },
});

const classScheduleIds = classSchedules.map((cs: { id: number }) => cs.id);
    if (classScheduleIds.length === 0) return res.json([]);

    const journals = await (prisma as any).journal.findMany({
      where: { schedule_id: { in: classScheduleIds } },
      orderBy: { created_at: 'desc' },
    });
    return res.json(journals);
  } catch (err) {
    console.error('Get journals error:', err);
    return res.status(500).json({
  error: String(err)
});
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const { class_schedule_id, slot_id, lesson_date, status, content } = req.body as JournalBody;

    if (!class_schedule_id || !slot_id || !lesson_date) {
      return res.status(400).json({ error: 'Horaire de classe, créneau et date sont obligatoires' });
    }

    const classSchedule = await verifyClassScheduleAccessForAlias(class_schedule_id, req.user!.userId, true, req.aliasAccess ?? null);
    if (!classSchedule) {
      return res.status(404).json({ error: 'Horaire de classe introuvable ou accès insuffisant' });
    }

    // YP-35 Phase 4 : traçabilité — classe source + enseignant propriétaire de la classe
    const sourceClass = await (prisma as any).class.findUnique({ where: { id: classSchedule.class_id } });

    const existingJournal = await (prisma as any).journal.findFirst({
  where: {
    schedule_id: class_schedule_id,
    slot_id,
    lesson_date,
  },
});

let journal;

if (existingJournal) {
  journal = await (prisma as any).journal.update({
    where: { id: existingJournal.id },
    data: {
      status: status ?? existingJournal.status,
      content: (content ?? {}) as never,
      ...(classSchedule.class_id !== null && { class_id: classSchedule.class_id }),
      ...(sourceClass?.user_id != null && { owner_user_id: sourceClass.user_id }),
    },
  });
} else {
  journal = await (prisma as any).journal.create({
    data: {
      user_id: req.user!.userId,
      schedule_id: class_schedule_id,
      slot_id,
      lesson_date,
      status: status ?? 'draft',
      content: (content ?? {}) as never,
      ...(classSchedule.class_id !== null && { class_id: classSchedule.class_id }),
      ...(sourceClass?.user_id != null && { owner_user_id: sourceClass.user_id }),
    },
  });
}

return res.status(201).json(journal);
  } catch (err) {
    console.error('Create journal error:', err);
    return res.status(500).json({
  error: String(err)
});

  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await (prisma as any).journal.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Journal introuvable' });

    if (existing.schedule_id) {
      const classSchedule = await verifyClassScheduleAccessForAlias(existing.schedule_id, req.user!.userId, true, req.aliasAccess ?? null);
      if (!classSchedule) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    } else {
      return res.status(403).json({ error: 'Journal non lié à un horaire de classe' });
    }

    const { status, content } = req.body as JournalBody;
    const updated = await (prisma as any).journal.update({
      where: { id },
      data: {
        ...(status !== undefined && { status }),
        ...(content !== undefined && { content: content as never }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update journal error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await (prisma as any).journal.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Journal introuvable' });

    if (existing.class_schedule_id) {
      const classSchedule = await verifyClassScheduleAccess(existing.class_schedule_id, req.user!.userId, true);
      if (!classSchedule) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    } else {
      return res.status(403).json({ error: 'Journal non lié à un horaire de classe' });
    }

    await (prisma as any).journal.delete({ where: { id } });
    return res.json({ message: 'Journal supprimé avec succès' });
  } catch (err) {
    console.error('Delete journal error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
