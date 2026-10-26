import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const pref = await prisma.dashboardPreference.findUnique({ where: { user_id: req.user!.userId } });
    if (!pref) {
      return res.json({ widgets: [], background: '' });
    }
    return res.json(pref);
  } catch (err) {
    console.error('Get dashboard preferences error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/', async (req: AuthedRequest, res: Response) => {
  try {
    const { widgets, background } = req.body as { widgets?: unknown; background?: string };

    const pref = await prisma.dashboardPreference.upsert({
      where: { user_id: req.user!.userId },
      create: {
        user_id: req.user!.userId,
        widgets: (widgets ?? []) as never,
        background: background ?? '',
      },
      update: {
        ...(widgets !== undefined && { widgets: widgets as never }),
        ...(background !== undefined && { background }),
      },
    });

    return res.json(pref);
  } catch (err) {
    console.error('Save dashboard preferences error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
