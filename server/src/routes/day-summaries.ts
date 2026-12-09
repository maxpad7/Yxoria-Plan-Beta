import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface DaySummaryBody {
  summary_date?: string;
  content?: string;
  class_id?: number | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// YP-88C : unicité « un résumé par jour et par classe ». class_id null =
// résumé personnel. La clé unique MySQL ne couvre pas les NULL (deux résumés
// personnels le même jour seraient tolérés par la base) : la règle est donc
// vérifiée applicativement ici, pour les résumés personnels comme de classe.
async function findDuplicate(userId: number, summaryDate: string, classId: number | null) {
  const rows = await prisma.daySummary.findMany({
    where: { user_id: userId, summary_date: summaryDate } as never,
  });
  return (rows as unknown as { id: number; class_id: number | null }[]).find((r) => r.class_id === classId) ?? null;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, undefined, req.aliasAccess ?? null);

    const classWhere: Record<string, unknown> = { class_id: { in: visibleClassIds } };

    const [classSummaries, personalSummaries] = await Promise.all([
      visibleClassIds.length > 0
        ? prisma.daySummary.findMany({
            where: classWhere as never,
            orderBy: [{ summary_date: 'desc' }, { id: 'desc' }],
          } as never)
        : Promise.resolve([] as never[]),
      prisma.daySummary.findMany({
        where: { user_id: req.user!.userId, class_id: null },
        orderBy: [{ summary_date: 'desc' }, { id: 'desc' }],
      } as never),
    ]);

    return res.json([...classSummaries, ...personalSummaries]);
  } catch (err) {
    console.error('Get day summaries error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as DaySummaryBody;
    if (!body.summary_date || !DATE_RE.test(body.summary_date)) {
      return res.status(400).json({ error: 'La date est obligatoire' });
    }
    if (!body.content || !body.content.trim()) {
      return res.status(400).json({ error: 'Le contenu du résumé est obligatoire' });
    }

    const classId = body.class_id ?? null;
    if (classId !== null) {
      if (!aliasCanAccessClass(req.aliasAccess ?? null, classId)) {
        return res.status(403).json({ error: 'Classe non autorisée' });
      }
      // YP-86C : créer dans une classe (la sienne ou partagée) exige la permission write
      if (!(await canManageClassRecord(req.user!.userId, classId, req.user!.userId, 'write'))) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    }

    const existing = await findDuplicate(req.user!.userId, body.summary_date, classId);
    if (existing) {
      return res.status(409).json({ error: 'Un résumé existe déjà pour cette date' });
    }

    const summary = await prisma.daySummary.create({
      data: {
        user_id: req.user!.userId,
        summary_date: body.summary_date,
        content: body.content.trim(),
        class_id: classId,
      } as never,
    });

    return res.status(201).json(summary);
  } catch (err) {
    console.error('Create day summary error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.daySummary.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Résumé introuvable' });
    const existingClassId = (existing as unknown as { class_id: number | null }).class_id;
    const existingUserId = (existing as unknown as { user_id: number }).user_id;
    const existingDate = (existing as unknown as { summary_date: string }).summary_date;

    const body = req.body as DaySummaryBody;
    if (body.content !== undefined && !body.content.trim()) {
      return res.status(400).json({ error: 'Le contenu du résumé est obligatoire' });
    }
    if (body.summary_date !== undefined && !DATE_RE.test(body.summary_date)) {
      return res.status(400).json({ error: 'Date invalide' });
    }

    // YP-86C : écriture = propriétaire de la classe OU partage write ; les
    // résumés personnels restent modifiables uniquement par leur créateur.
    // Contrôles sur l'ancienne classe ET la nouvelle (rattachement/détachement).
    const newClassId = body.class_id !== undefined ? body.class_id : existingClassId;
    const canEditOld = await canManageClassRecord(req.user!.userId, existingClassId, existingUserId, 'write');
    const canEditNew = await canManageClassRecord(req.user!.userId, newClassId ?? null, req.user!.userId, 'write');
    const aliasOk = aliasCanAccessClass(req.aliasAccess ?? null, existingClassId)
      && aliasCanAccessClass(req.aliasAccess ?? null, newClassId ?? null);
    if (!canEditOld || !canEditNew || !aliasOk) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const newDate = body.summary_date ?? existingDate;
    if (body.summary_date !== undefined && body.summary_date !== existingDate) {
      const duplicate = await findDuplicate(req.user!.userId, newDate, newClassId ?? null);
      if (duplicate && duplicate.id !== id) {
        return res.status(409).json({ error: 'Un résumé existe déjà pour cette date' });
      }
    }

    const updated = await prisma.daySummary.update({
      where: { id } as never,
      data: {
        ...(body.summary_date !== undefined && { summary_date: body.summary_date }),
        ...(body.content !== undefined && { content: body.content.trim() }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
      } as never,
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update day summary error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.daySummary.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Résumé introuvable' });
    const existingClassId = (existing as unknown as { class_id: number | null }).class_id;
    const existingUserId = (existing as unknown as { user_id: number }).user_id;

    const canEdit = await canManageClassRecord(req.user!.userId, existingClassId, existingUserId, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existingClassId);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.daySummary.delete({ where: { id } as never });
    return res.json({ message: 'Résumé supprimé avec succès' });
  } catch (err) {
    console.error('Delete day summary error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
