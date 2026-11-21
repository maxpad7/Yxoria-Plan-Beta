import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface DaySummaryBody {
  summary_date?: string;
  content?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const summaries = await prisma.daySummary.findMany({
      where: { user_id: req.user!.userId },
      orderBy: [{ summary_date: 'desc' }, { id: 'desc' }],
    } as never);
    return res.json(summaries);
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

    const existing = await prisma.daySummary.findUnique({
      where: { user_id_summary_date: { user_id: req.user!.userId, summary_date: body.summary_date } } as never,
    });
    if (existing) {
      return res.status(409).json({ error: 'Un résumé existe déjà pour cette date' });
    }

    const summary = await prisma.daySummary.create({
      data: {
        user_id: req.user!.userId,
        summary_date: body.summary_date,
        content: body.content.trim(),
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
    if ((existing as unknown as { user_id: number }).user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const body = req.body as DaySummaryBody;
    if (body.content !== undefined && !body.content.trim()) {
      return res.status(400).json({ error: 'Le contenu du résumé est obligatoire' });
    }
    if (body.summary_date !== undefined && !DATE_RE.test(body.summary_date)) {
      return res.status(400).json({ error: 'Date invalide' });
    }
    if (body.summary_date !== undefined && body.summary_date !== existing.summary_date) {
      const duplicate = await prisma.daySummary.findUnique({
        where: { user_id_summary_date: { user_id: req.user!.userId, summary_date: body.summary_date } } as never,
      });
      if (duplicate) {
        return res.status(409).json({ error: 'Un résumé existe déjà pour cette date' });
      }
    }

    const updated = await prisma.daySummary.update({
      where: { id } as never,
      data: {
        ...(body.summary_date !== undefined && { summary_date: body.summary_date }),
        ...(body.content !== undefined && { content: body.content.trim() }),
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
    if ((existing as unknown as { user_id: number }).user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await prisma.daySummary.delete({ where: { id } as never });
    return res.json({ message: 'Résumé supprimé avec succès' });
  } catch (err) {
    console.error('Delete day summary error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
