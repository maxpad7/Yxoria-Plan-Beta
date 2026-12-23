import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    // YP-96B : préférences distinctes pour le compte principal (alias_id = 0)
    // et chaque Alias (alias_id = identifiant réel). La sentinelle 0 garantit
    // l'unicité réelle en base (un index unique n'oblige pas l'unicité des NULL).
    const aliasKey = req.aliasAccess ? { user_id_alias_id: { user_id: req.user!.userId, alias_id: req.aliasAccess.aliasId } } : { user_id_alias_id: { user_id: req.user!.userId, alias_id: 0 } };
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

    // YP-96B : même clé sentinelle en écriture (0 = compte principal).
    const aliasKey = req.aliasAccess ? { user_id_alias_id: { user_id: req.user!.userId, alias_id: req.aliasAccess.aliasId } } : { user_id_alias_id: { user_id: req.user!.userId, alias_id: 0 } };
    const pref = await prisma.dashboardPreference.upsert({
      where: aliasKey as never,
      create: {
        user_id: req.user!.userId,
        alias_id: req.aliasAccess ? req.aliasAccess.aliasId : 0,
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
