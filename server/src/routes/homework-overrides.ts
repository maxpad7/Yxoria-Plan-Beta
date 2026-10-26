import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface OverrideBody {
  homework_id?: number;
  student_id?: number;
  content?: string;
  remarks?: string;
  is_hidden?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const homeworkId = req.query.homework_id ? parseInt(req.query.homework_id as string, 10) : undefined;
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const homeworkIdsParam = req.query.homework_ids as string | undefined;

    const where: { user_id: number; homework_id?: number; student_id?: number; homework_id_in?: number[] } = {
      user_id: req.user!.userId,
    };

    if (homeworkId !== undefined) where.homework_id = homeworkId;
    if (studentId !== undefined) where.student_id = studentId;
    if (homeworkIdsParam) {
      where.homework_id_in = homeworkIdsParam.split(',').map((id) => parseInt(id, 10)).filter((n) => !isNaN(n));
    }

    const filter: { user_id: number; homework_id?: number; student_id?: number; homework_id_in?: number[] } = { user_id: req.user!.userId };
    if (homeworkId !== undefined) filter.homework_id = homeworkId;
    if (studentId !== undefined) filter.student_id = studentId;
    if (homeworkIdsParam) {
      filter.homework_id_in = homeworkIdsParam.split(',').map((id) => parseInt(id, 10)).filter((n) => !isNaN(n));
    }

    const overrides = await prisma.homeworkOverride.findMany({ where: filter });

    return res.json(overrides);
  } catch (err) {
    console.error('Get homework overrides error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as OverrideBody;
    if (!body.homework_id || !body.student_id) {
      return res.status(400).json({ error: 'homework_id et student_id sont obligatoires' });
    }

    const homework = await prisma.homework.findUnique({ where: { id: body.homework_id } });
    if (!homework || homework.user_id !== req.user!.userId) {
      return res.status(404).json({ error: 'Devoir introuvable' });
    }

    const override = await prisma.homeworkOverride.upsert({
      where: { homework_id_student_id: { homework_id: body.homework_id, student_id: body.student_id } },
      create: {
        user_id: req.user!.userId,
        homework_id: body.homework_id,
        student_id: body.student_id,
        content: body.content ?? '',
        remarks: body.remarks ?? '',
        is_hidden: body.is_hidden ?? false,
      },
      update: {
        content: body.content ?? '',
        remarks: body.remarks ?? '',
        is_hidden: body.is_hidden ?? false,
      },
    });

    return res.status(201).json(override);
  } catch (err) {
    console.error('Create homework override error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.homeworkOverride.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Override introuvable' });
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as OverrideBody;
    const updated = await prisma.homeworkOverride.update({
      where: { id },
      data: {
        ...(body.content !== undefined && { content: body.content }),
        ...(body.remarks !== undefined && { remarks: body.remarks }),
        ...(body.is_hidden !== undefined && { is_hidden: body.is_hidden }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update homework override error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.homeworkOverride.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Override introuvable' });
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.homeworkOverride.delete({ where: { id } });
    return res.json({ message: 'Override supprimé' });
  } catch (err) {
    console.error('Delete homework override error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
