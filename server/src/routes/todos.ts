import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface TodoBody {
  title?: string;
  done?: boolean;
  sort_order?: number;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const tasks = await prisma.todoTask.findMany({
      where: { user_id: req.user!.userId },
      orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
    } as never);
    return res.json(tasks);
  } catch (err) {
    console.error('Get todos error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as TodoBody;
    if (!body.title || !body.title.trim()) {
      return res.status(400).json({ error: 'Le titre est obligatoire' });
    }

    const maxTask = await prisma.todoTask.findFirst({
      where: { user_id: req.user!.userId },
      orderBy: { sort_order: 'desc' },
    } as never);
    const nextOrder = ((maxTask as unknown as { sort_order?: number } | null)?.sort_order ?? 0) + 1;

    const task = await prisma.todoTask.create({
      data: {
        user_id: req.user!.userId,
        title: body.title.trim(),
        done: body.done ?? false,
        sort_order: body.sort_order ?? nextOrder,
      } as never,
    });

    return res.status(201).json(task);
  } catch (err) {
    console.error('Create todo error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.todoTask.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Tâche introuvable' });
    if ((existing as unknown as { user_id: number }).user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const body = req.body as TodoBody;
    const updated = await prisma.todoTask.update({
      where: { id } as never,
      data: {
        ...(body.title !== undefined && { title: body.title.trim() }),
        ...(body.done !== undefined && { done: body.done }),
        ...(body.sort_order !== undefined && { sort_order: body.sort_order }),
      } as never,
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update todo error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.todoTask.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Tâche introuvable' });
    if ((existing as unknown as { user_id: number }).user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await prisma.todoTask.delete({ where: { id } as never });
    return res.json({ message: 'Tâche supprimée avec succès' });
  } catch (err) {
    console.error('Delete todo error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
