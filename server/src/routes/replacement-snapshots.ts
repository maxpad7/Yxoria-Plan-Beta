import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

// YP-98B : instantanés historiques des dossiers de remplacement.
// Contenu sensible (photos, coordonnées familiales, suivis de mineurs) :
// accès réservé au propriétaire — aucun Alias, même en écriture, aucun lien
// public. Aucun secret Wi-Fi n'y est jamais stocké (YP-98 §7).

const router = Router();

router.use(authMiddleware);

interface SnapshotBody {
  period_start?: string;
  period_end?: string;
  class_ids?: number[];
  class_names?: string[];
  alias_id?: number | null;
  dossier?: unknown;
}

function refuseAlias(req: AuthedRequest, res: Response): number | null {
  if (req.aliasAccess) {
    res.status(403).json({ error: 'Action réservée au compte principal' });
    return null;
  }
  return req.user!.userId;
}

// POST — fige le dossier au moment de la finalisation (action explicite de
// l'enseignant). Anti-doublon : un instantané identique (même propriétaire,
// même période, même Alias) créé dans les 2 dernières minutes est retourné
// tel quel — un double-clic ou un rafraîchissement ne crée pas de doublon.
router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = refuseAlias(req, res);
    if (!userId) return;

    const body = req.body as SnapshotBody;
    if (
      typeof body.period_start !== 'string' || !body.period_start ||
      typeof body.period_end !== 'string' || !body.period_end ||
      !Array.isArray(body.class_ids) || !body.dossier
    ) {
      return res.status(400).json({ error: 'Données du dossier incomplètes' });
    }

    const dedupeSince = new Date(Date.now() - 2 * 60 * 1000);
    const existing = await (prisma as any).replacementSnapshot.findFirst({
      where: {
        user_id: userId,
        period_start: body.period_start,
        period_end: body.period_end,
        alias_id: body.alias_id ?? null,
        created_at: { gte: dedupeSince },
      },
    });
    if (existing) return res.json(existing);

    const snapshot = await (prisma as any).replacementSnapshot.create({
      data: {
        user_id: userId,
        alias_id: typeof body.alias_id === 'number' ? body.alias_id : null,
        period_start: body.period_start,
        period_end: body.period_end,
        class_ids: body.class_ids,
        class_names: Array.isArray(body.class_names) ? body.class_names : [],
        dossier: body.dossier,
        format_version: 1,
      },
    });
    return res.status(201).json(snapshot);
  } catch (err) {
    console.error('Create replacement snapshot error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET — liste des dossiers précédents (résumés, sans le contenu figé).
router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = refuseAlias(req, res);
    if (!userId) return;

    const snapshots = await (prisma as any).replacementSnapshot.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      select: {
        id: true,
        period_start: true,
        period_end: true,
        class_ids: true,
        class_names: true,
        alias_id: true,
        format_version: true,
        created_at: true,
      },
    });
    return res.json(snapshots);
  } catch (err) {
    console.error('List replacement snapshots error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /:id — dossier figé complet (consultation, réimpression).
router.get('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = refuseAlias(req, res);
    if (!userId) return;

    const id = parseInt(req.params.id, 10);
    const snapshot = await (prisma as any).replacementSnapshot.findUnique({ where: { id } });
    if (!snapshot || snapshot.user_id !== userId) {
      return res.status(404).json({ error: 'Dossier introuvable' });
    }
    return res.json(snapshot);
  } catch (err) {
    console.error('Get replacement snapshot error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
