import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface CarnetBody {
  content?: string;
  important_for_replacement?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const notes = await prisma.carnetNote.findMany({
      where: { user_id: req.user!.userId },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    } as never);
    return res.json(notes);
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

    const note = await prisma.carnetNote.create({
      data: {
        user_id: req.user!.userId,
        content: body.content.trim(),
        important_for_replacement: body.important_for_replacement ?? false,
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
    if ((existing as unknown as { user_id: number }).user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const body = req.body as CarnetBody;
    if (body.content !== undefined && !body.content.trim()) {
      return res.status(400).json({ error: 'Le contenu de la note est obligatoire' });
    }

    const updated = await prisma.carnetNote.update({
      where: { id } as never,
      data: {
        ...(body.content !== undefined && { content: body.content.trim() }),
        ...(body.important_for_replacement !== undefined && { important_for_replacement: body.important_for_replacement }),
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
    if ((existing as unknown as { user_id: number }).user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await prisma.carnetNote.delete({ where: { id } as never });
    return res.json({ message: 'Note supprimée avec succès' });
  } catch (err) {
    console.error('Delete carnet note error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
