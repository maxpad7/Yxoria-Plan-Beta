import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

// Complément YP-37 : un compte Alias ne peut jamais créer, modifier ni supprimer
// une année scolaire — même en mode « modifiable ». Toute écriture est refusée ici.
function refuseAliasWrites(req: AuthedRequest, res: Response): boolean {
  if (req.aliasAccess) {
    res.status(403).json({ error: 'Action réservée au compte principal' });
    return true;
  }
  return false;
}

interface SchoolYearBody {
  name?: string;
  start_date?: string;
  end_date?: string;
  is_active?: boolean;
  is_primary?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const years = await prisma.schoolYear.findMany({
      where: { user_id: req.user!.userId },
      orderBy: { start_date: 'desc' },
    });
    return res.json(years);
  } catch (err) {
    console.error('Get school years error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    if (refuseAliasWrites(req, res)) return;
    const { name, start_date, end_date, is_active, is_primary } = req.body as SchoolYearBody;

    if (!name || !start_date || !end_date) {
      return res.status(400).json({ error: 'Nom, date de début et date de fin sont obligatoires' });
    }

    if (is_active) {
      await prisma.schoolYear.updateMany({
        where: { user_id: req.user!.userId, is_active: true },
        data: { is_active: false },
      });
    }

    if (is_primary) {
      await prisma.schoolYear.updateMany({
        where: { user_id: req.user!.userId, is_primary: true },
        data: { is_primary: false },
      });
    }

    const year = await prisma.schoolYear.create({
      data: {
        user_id: req.user!.userId,
        name,
        start_date,
        end_date,
        is_active: is_active ?? false,
        is_primary: is_primary ?? false,
      },
    });

    return res.status(201).json(year);
  } catch (err) {
    console.error('Create school year error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    if (refuseAliasWrites(req, res)) return;
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.schoolYear.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Année scolaire introuvable' });
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    const { name, start_date, end_date, is_active, is_primary } = req.body as SchoolYearBody;

    if (is_active) {
      await prisma.schoolYear.updateMany({
        where: { user_id: req.user!.userId, is_active: true, id: { not: id } },
        data: { is_active: false },
      });
    }

    if (is_primary) {
      await prisma.schoolYear.updateMany({
        where: { user_id: req.user!.userId, is_primary: true, id: { not: id } },
        data: { is_primary: false },
      });
    }

    const updated = await prisma.schoolYear.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(start_date !== undefined && { start_date }),
        ...(end_date !== undefined && { end_date }),
        ...(is_active !== undefined && { is_active }),
        ...(is_primary !== undefined && { is_primary }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update school year error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    if (refuseAliasWrites(req, res)) return;
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.schoolYear.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Année scolaire introuvable' });
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.schoolYear.delete({ where: { id } });
    return res.json({ message: 'Année scolaire supprimée avec succès' });
  } catch (err) {
    console.error('Delete school year error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
