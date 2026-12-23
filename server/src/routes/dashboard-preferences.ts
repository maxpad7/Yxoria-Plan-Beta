import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    // YP-96 : préférences distinctes pour le compte principal et chaque Alias
    // (le tableau de bord d'un Alias ne lit ni n'écrase plus celui du principal).
    const aliasKey = req.aliasAccess ? { user_id_alias_id: { user_id: req.user!.userId, alias_id: req.aliasAccess.aliasId } } : { user_id: req.user!.userId };
    const pref = await prisma.dashboardPreference.findUnique({ where: aliasKey as never });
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

    // YP-96 : même séparation en écriture (upsert sous la clé composite).
    const aliasKey = req.aliasAccess ? { user_id_alias_id: { user_id: req.user!.userId, alias_id: req.aliasAccess.aliasId } } : { user_id: req.user!.userId };
    const pref = await prisma.dashboardPreference.upsert({
      where: aliasKey as never,
      create: {
        user_id: req.user!.userId,
        alias_id: req.aliasAccess ? req.aliasAccess.aliasId : null,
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
