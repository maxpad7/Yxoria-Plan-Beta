import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface CarnetBody {
  content?: string;
  important_for_replacement?: boolean;
  class_id?: number | null;
}

// YP-88C : lecture collaborative — notes personnelles de l'utilisateur + notes
// des classes visibles (propres ou reçues en partage). Ligne sans classe =
// strictement individuelle. Pas de filtre d'année sur les lignes (YP-86J) :
// l'année reste garantie par les classes visibles.
router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, undefined, req.aliasAccess ?? null);

    const classWhere: Record<string, unknown> = { class_id: { in: visibleClassIds } };

    const [classNotes, personalNotes] = await Promise.all([
      visibleClassIds.length > 0
        ? prisma.carnetNote.findMany({
            where: classWhere as never,
            orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
          } as never)
        : Promise.resolve([] as never[]),
      prisma.carnetNote.findMany({
        where: { user_id: req.user!.userId, class_id: null },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      } as never),
    ]);

    return res.json([...classNotes, ...personalNotes]);
  } catch (err) {
    console.error('Get carnet notes error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as CarnetBody;
    if (!body.content || !body.content.trim()) {
      return res.status(400).json({ error: 'Le contenu de la note est obligatoire' });
    }

    if (body.class_id != null) {
      if (!aliasCanAccessClass(req.aliasAccess ?? null, body.class_id)) {
        return res.status(403).json({ error: 'Classe non autorisée' });
      }
      // YP-86C : créer dans une classe (la sienne ou partagée) exige la permission write
      if (!(await canManageClassRecord(req.user!.userId, body.class_id, req.user!.userId, 'write'))) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    }

    const note = await prisma.carnetNote.create({
      data: {
        user_id: req.user!.userId,
        content: body.content.trim(),
        important_for_replacement: body.important_for_replacement ?? false,
        class_id: body.class_id ?? null,
      } as never,
    });

    return res.status(201).json(note);
  } catch (err) {
    console.error('Create carnet note error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.carnetNote.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Note introuvable' });
    const existingClassId = (existing as unknown as { class_id: number | null }).class_id;
    const existingUserId = (existing as unknown as { user_id: number }).user_id;

    const body = req.body as CarnetBody;
    if (body.content !== undefined && !body.content.trim()) {
      return res.status(400).json({ error: 'Le contenu de la note est obligatoire' });
    }

    // YP-86C : écriture = propriétaire de la classe OU partage write ; les notes
    // personnelles restent modifiables uniquement par leur créateur. Contrôles
    // sur l'ancienne classe ET la nouvelle (rattachement / détachement).
    const canEditOld = await canManageClassRecord(req.user!.userId, existingClassId, existingUserId, 'write');
    const newClassId = body.class_id !== undefined ? body.class_id : existingClassId;
    const canEditNew = await canManageClassRecord(req.user!.userId, newClassId ?? null, req.user!.userId, 'write');
    const aliasOk = aliasCanAccessClass(req.aliasAccess ?? null, existingClassId)
      && aliasCanAccessClass(req.aliasAccess ?? null, newClassId ?? null);
    if (!canEditOld || !canEditNew || !aliasOk) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const updated = await prisma.carnetNote.update({
      where: { id } as never,
      data: {
        ...(body.content !== undefined && { content: body.content.trim() }),
        ...(body.important_for_replacement !== undefined && { important_for_replacement: body.important_for_replacement }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
      } as never,
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update carnet note error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.carnetNote.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Note introuvable' });
    const existingClassId = (existing as unknown as { class_id: number | null }).class_id;
    const existingUserId = (existing as unknown as { user_id: number }).user_id;

    const canEdit = await canManageClassRecord(req.user!.userId, existingClassId, existingUserId, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existingClassId);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.carnetNote.delete({ where: { id } as never });
    return res.json({ message: 'Note supprimée avec succès' });
  } catch (err) {
    console.error('Delete carnet note error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
