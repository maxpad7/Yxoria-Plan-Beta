import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getSharedClassIds, hasSharedAccess } from '../lib/share-helpers.js';
import { aliasCanAccessClass, aliasFilterClassIds } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

async function verifyClassOwnership(classId: number, userId: number) {
  const cls = await prisma.class.findUnique({ where: { id: classId } });
  if (!cls) return null;
  if (cls.user_id !== userId) return null;
  return cls;
}

async function canAccessClass(classId: number, userId: number): Promise<boolean> {
  const cls = await verifyClassOwnership(classId, userId);
  if (cls) return true;
  return hasSharedAccess(userId, classId, 'read');
}

interface PlanBody {
  class_id?: number;
  name?: string;
  plan_type?: string;
  items?: unknown;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;

    if (classId !== undefined) {
      if (!(await canAccessClass(classId, req.user!.userId)) || !aliasCanAccessClass(req.aliasAccess ?? null, classId)) {
        return res.status(404).json({ error: 'Classe introuvable' });
      }
      const plans = await prisma.classPlan.findMany({
        where: { class_id: classId },
        orderBy: { created_at: 'desc' },
      });
      return res.json(plans);
    }

    const ownClasses = await prisma.class.findMany({
      where: { user_id: req.user!.userId },
      select: { id: true },
    });
    const ownClassIds = ownClasses.map((c: { id: number }) => c.id);
    const { classIds: sharedClassIds } = await getSharedClassIds(req.user!.userId);
    const allClassIds = aliasFilterClassIds(req.aliasAccess ?? null, [...new Set([...ownClassIds, ...sharedClassIds])]);

    if (allClassIds.length === 0) {
      return res.json([]);
    }

    const plans = await prisma.classPlan.findMany({
      where: { class_id: { in: allClassIds } },
      orderBy: { created_at: 'desc' },
    });
    return res.json(plans);
  } catch (err) {
    console.error('Get plans error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const { class_id, name, plan_type, items } = req.body as PlanBody;

    if (!class_id || !name) {
      return res.status(400).json({ error: 'Classe et nom sont obligatoires' });
    }

    if (!aliasCanAccessClass(req.aliasAccess ?? null, class_id)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }

    const cls = await verifyClassOwnership(class_id, req.user!.userId);
    if (!cls) {
      if (!(await hasSharedAccess(req.user!.userId, class_id, 'write'))) {
        return res.status(404).json({ error: 'Classe introuvable' });
      }
    }

    const plan = await prisma.classPlan.create({
      data: {
        class_id,
        name,
        plan_type: plan_type ?? 'classroom',
        items: (items ?? []) as never,
      },
    });

    return res.status(201).json(plan);
  } catch (err) {
    console.error('Create plan error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }

    const existing = await prisma.classPlan.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Plan introuvable' });
    }

    const cls = await verifyClassOwnership(existing.class_id, req.user!.userId);
    if (!cls) {
      if (!(await hasSharedAccess(req.user!.userId, existing.class_id, 'write'))) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    }
    if (!aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const { name, items } = req.body as PlanBody;

    const updated = await prisma.classPlan.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(items !== undefined && { items: items as never }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update plan error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/:id/duplicate', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }

    const existing = await prisma.classPlan.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Plan introuvable' });
    }

    if (!(await canAccessClass(existing.class_id, req.user!.userId)) || !aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const { name } = req.body as { name?: string };

    const duplicated = await prisma.classPlan.create({
      data: {
        class_id: existing.class_id,
        name: name || `${existing.name} (copie)`,
        plan_type: existing.plan_type,
        items: existing.items as never,
      },
    });

    return res.status(201).json(duplicated);
  } catch (err) {
    console.error('Duplicate plan error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }

    const existing = await prisma.classPlan.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Plan introuvable' });
    }

    const cls = await verifyClassOwnership(existing.class_id, req.user!.userId);
    if (!cls) {
      if (!(await hasSharedAccess(req.user!.userId, existing.class_id, 'write'))) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    }
    if (!aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await prisma.classPlan.delete({ where: { id } });

    return res.json({ message: 'Plan supprimé avec succès' });
  } catch (err) {
    console.error('Delete plan error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
