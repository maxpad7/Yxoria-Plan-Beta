import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getAccessibleShares, hasSharedAccess } from '../lib/share-helpers.js';

const router = Router();

router.use(authMiddleware);

interface ExceptionBody {
  school_year_id?: number | null;
  scope?: string; // 'personal' | 'class'
  title?: string;
  type?: string;
  custom_type?: string;
  start_date?: string;
  end_date?: string;
  all_day?: boolean;
  start_time?: string;
  end_time?: string;
  class_id?: number | null;
  location?: string;
  description?: string;
  affects_slots?: boolean;
  color?: string;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;

    // YP-95 : pour une classe partagée, la visibilité est portée par la CLASSE
    // (leçon YP-86J : jamais par l'année du lecteur). Les exceptions de classe
    // vues via un partage remontent quelle que soit leur année d'origine.
    // All exceptions owned by the current user (personal + class) — single source.
    const ownWhere: Record<string, unknown> = { user_id: req.user!.userId };
    if (schoolYearId !== undefined) ownWhere.school_year_id = schoolYearId;
    if (classId !== undefined) ownWhere.class_id = classId;
    const ownExceptions = await prisma.scheduleException.findMany({
      where: ownWhere as any,
      orderBy: { start_date: 'desc' },
    });

    // Class-scoped exceptions belong to the CLASS, not the creator.
    // Gather ALL class IDs the user can access: own classes + classes shared with them.
    // Then fetch every class exception on those classes, regardless of who created them.
    const ownClasses = await (prisma as any).class.findMany({ where: { user_id: req.user!.userId }, select: { id: true } });
    const accessibleClassIds = new Set<number>(ownClasses.map((c: { id: number }) => c.id));

    const shares = await getAccessibleShares(req.user!.userId);
    for (const s of shares) for (const cid of s.class_ids) accessibleClassIds.add(cid);

    const sharedExc: typeof ownExceptions = [];
    if (accessibleClassIds.size > 0) {
      const sharedWhere: Record<string, unknown> = {
        class_id: { in: Array.from(accessibleClassIds) },
      };
      if (classId !== undefined) {
        sharedWhere.class_id = classId;
      } else if (schoolYearId !== undefined) {
        // YP-95 : exception de classe partagée d'une autre année que l'année
        // active du lecteur — visible par sa classe (déjà garantie par le filtre
        // class_id ci-dessus) même si son school_year_id diffère ; on ne filtre
        // donc PAS par school_year_id ici (leçon YP-86J).
      }
      const items = await prisma.scheduleException.findMany({ where: sharedWhere as any, orderBy: { start_date: 'desc' } });
      sharedExc.push(...(items as any[]).filter((e: any) => e.user_id !== req.user!.userId));
    }

    // Dedup by id across own + shared (shared may re-include items already owned).
    // scope is not stored in the DB: derive it from class_id (class exception = class linked).
    const seen = new Set<number>();
    const merged = [...ownExceptions, ...sharedExc].filter((e: any) => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    }).map((e: any) => ({
      ...e,
      scope: e.class_id !== null && e.class_id !== undefined ? 'class' : 'personal',
    }));
    return res.json(merged);
  } catch (err) {
    console.error('Get schedule exceptions error:', err);
    return res.status(500).json({
  error: String(err)
});

  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as ExceptionBody;

    if (!body.type || !body.start_date || !body.end_date) {
      return res.status(400).json({ error: 'Raison et dates sont obligatoires' });
    }

    const scope = body.scope === 'class' ? 'class' : 'personal';

    // If scope is 'class', class_id is required
    if (scope === 'class' && !body.class_id) {
      return res.status(400).json({ error: 'Une classe est obligatoire pour une exception de classe' });
    }

    // scope is derived from class_id — it is not a database column.
    const exception = await prisma.scheduleException.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        title: body.title ?? '',
        type: body.type,
        custom_type: body.custom_type ?? '',
        start_date: body.start_date,
        end_date: body.end_date,
        all_day: body.all_day ?? true,
        start_time: body.start_time ?? '',
        end_time: body.end_time ?? '',
        class_id: scope === 'class' ? (body.class_id ?? null) : null,
        location: body.location ?? '',
        description: body.description ?? '',
        affects_slots: body.affects_slots ?? true,
        color: body.color ?? '#f59e0b',
      },
    });

    return res.status(201).json({
      ...exception,
      scope: exception.class_id !== null && exception.class_id !== undefined ? 'class' : 'personal',
    });
  } catch (err) {
    console.error('Create schedule exception error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.scheduleException.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Exception introuvable' });

    const canEdit = existing.user_id === req.user!.userId ||
      (existing.class_id !== null && await hasSharedAccess(req.user!.userId, existing.class_id, 'write'));
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as ExceptionBody;

    const updated = await prisma.scheduleException.update({
      where: { id },
      data: {
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
        ...(body.title !== undefined && { title: body.title }),
        ...(body.type !== undefined && { type: body.type }),
        ...(body.custom_type !== undefined && { custom_type: body.custom_type }),
        ...(body.start_date !== undefined && { start_date: body.start_date }),
        ...(body.end_date !== undefined && { end_date: body.end_date }),
        ...(body.all_day !== undefined && { all_day: body.all_day }),
        ...(body.start_time !== undefined && { start_time: body.start_time }),
        ...(body.end_time !== undefined && { end_time: body.end_time }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.location !== undefined && { location: body.location }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.affects_slots !== undefined && { affects_slots: body.affects_slots }),
        ...(body.color !== undefined && { color: body.color }),
      },
    });

    return res.json({
      ...updated,
      scope: updated.class_id !== null && updated.class_id !== undefined ? 'class' : 'personal',
    });
  } catch (err) {
    console.error('Update schedule exception error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.scheduleException.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Exception introuvable' });

    const canEdit = existing.user_id === req.user!.userId ||
      (existing.class_id !== null && await hasSharedAccess(req.user!.userId, existing.class_id, 'write'));
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.scheduleException.delete({ where: { id } });
    return res.json({ message: 'Exception supprimée avec succès' });
  } catch (err) {
    console.error('Delete schedule exception error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
