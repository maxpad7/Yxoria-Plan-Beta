import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface ShareBody {
  recipient_email?: string;
  class_ids?: number[];
  permission?: 'read' | 'write';
}

interface AcceptBody {
  target_school_year_id?: number;
}

async function buildShareResponse(shareId: number) {
  const share = await (prisma as any).share.findUnique({ where: { id: shareId } });
  if (!share) return null;

  const shareClasses = await (prisma as any).shareClass.findMany({ where: { share_id: shareId } });

  const [recipient, owner, classes] = await Promise.all([
    (prisma as any).user.findUnique({ where: { id: share.recipient_user_id } }),
    (prisma as any).user.findUnique({ where: { id: share.owner_user_id } }),
    Promise.all(
      shareClasses.map((sc: { class_id: number }) =>
        (prisma as any).class.findUnique({ where: { id: sc.class_id } }),
      ),
    ),
  ]);

  const validClasses = classes.filter(Boolean);

  return {
    ...share,
    recipient_name: recipient ? `${recipient.firstname} ${recipient.lastname}` : '—',
    recipient_email: recipient ? recipient.email : '—',
    owner_name: owner ? `${owner.firstname} ${owner.lastname}` : '—',
    owner_email: owner ? owner.email : '—',
    class_ids: shareClasses.map((sc: { class_id: number }) => sc.class_id),
    class_names: validClasses.map((c: { id: number; name: string; level: string }) => ({
      id: c.id,
      name: c.name,
      level: c.level,
    })),
    permission: share.permission || 'read',
    accepted: share.target_school_year_id !== null,
    target_school_year_id: share.target_school_year_id ?? null,
  };
}

router.get('/users/search', async (req: AuthedRequest, res: Response) => {
  try {
    const query = (req.query.q as string || '').trim().toLowerCase();
    if (query.length < 2) return res.json([]);

    const users = await (prisma as any).user.findMany({});
    const filtered = users
      .filter((u: { id: number; email: string; firstname: string; lastname: string; is_active: boolean }) =>
        u.id !== req.user!.userId &&
        u.is_active &&
        (u.email.toLowerCase().includes(query) ||
          `${u.firstname} ${u.lastname}`.toLowerCase().includes(query))
      )
      .map((u: { id: number; firstname: string; lastname: string; email: string }) => ({
        id: u.id,
        firstname: u.firstname,
        lastname: u.lastname,
        email: u.email,
      }));

    return res.json(filtered);
  } catch (err) {
    console.error('Search users error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const type = req.query.type as string | undefined;

    if (type === 'received') {
      const shares = await (prisma as any).share.findMany({
        where: { recipient_user_id: req.user!.userId },
        orderBy: { created_at: 'desc' },
      });
      const enriched = await Promise.all(
        shares.map(async (s: { id: number }) => {
          const data = await buildShareResponse(s.id);
          return data ? { ...data, direction: 'received' as const } : null;
        }),
      );
      return res.json(enriched.filter(Boolean));
    }

    const shares = await (prisma as any).share.findMany({
      where: { owner_user_id: req.user!.userId },
      orderBy: { created_at: 'desc' },
    });
    const enriched = await Promise.all(
      shares.map(async (s: { id: number }) => {
        const data = await buildShareResponse(s.id);
        return data ? { ...data, direction: 'sent' as const } : null;
      }),
    );
    return res.json(enriched.filter(Boolean));
  } catch (err) {
    console.error('List shares error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.get('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const share = await (prisma as any).share.findUnique({ where: { id } });
    if (!share) return res.status(404).json({ error: 'Partage introuvable' });
    if (share.owner_user_id !== req.user!.userId && share.recipient_user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const data = await buildShareResponse(id);
    return res.json(data);
  } catch (err) {
    console.error('Get share error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as ShareBody;

    if (!body.recipient_email) {
      return res.status(400).json({ error: 'Email du destinataire obligatoire' });
    }
    if (!body.class_ids || body.class_ids.length === 0) {
      return res.status(400).json({ error: 'Sélectionnez au moins une classe' });
    }
    if (body.permission !== 'read' && body.permission !== 'write') {
      return res.status(400).json({ error: 'Niveau d\'accès invalide' });
    }

    const recipient = await (prisma as any).user.findUnique({
      where: { email: body.recipient_email.toLowerCase() },
    });
    if (!recipient) {
      return res.status(404).json({ error: 'Aucun utilisateur trouvé avec cet email' });
    }
    if (recipient.id === req.user!.userId) {
      return res.status(400).json({ error: 'Vous ne pouvez pas partager avec vous-même' });
    }

    for (const classId of body.class_ids) {
      const cls = await (prisma as any).class.findUnique({ where: { id: classId } });
      if (!cls) {
        return res.status(404).json({ error: `Classe ${classId} introuvable` });
      }
      if (cls.user_id !== req.user!.userId) {
        return res.status(403).json({ error: 'Vous ne pouvez pas partager une classe qui ne vous appartient pas' });
      }
    }

    const share = await (prisma as any).share.create({
      data: {
        owner_user_id: req.user!.userId,
        recipient_user_id: recipient.id,
        school_year_id: null,
        target_school_year_id: null,
        permission: body.permission,
      },
    });

    for (const classId of body.class_ids) {
      await (prisma as any).shareClass.create({
        data: { share_id: share.id, class_id: classId },
      });
    }

    const data = await buildShareResponse(share.id);
    return res.status(201).json(data);
  } catch (err) {
    console.error('Create share error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/:id/accept', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const share = await (prisma as any).share.findUnique({ where: { id } });
    if (!share) return res.status(404).json({ error: 'Partage introuvable' });
    if (share.recipient_user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const body = req.body as AcceptBody;
    if (!body.target_school_year_id) {
      return res.status(400).json({ error: 'L\'année scolaire de destination est obligatoire' });
    }

    const year = await (prisma as any).schoolYear.findUnique({ where: { id: body.target_school_year_id } });
    if (!year) {
      return res.status(404).json({ error: 'Année scolaire introuvable' });
    }

    await (prisma as any).share.update({
      where: { id },
      data: { target_school_year_id: body.target_school_year_id },
    });

    const data = await buildShareResponse(id);
    return res.json(data);
  } catch (err) {
    console.error('Accept share error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/:id/decline', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const share = await (prisma as any).share.findUnique({ where: { id } });
    if (!share) return res.status(404).json({ error: 'Partage introuvable' });
    if (share.recipient_user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await (prisma as any).share.update({
      where: { id },
      data: { target_school_year_id: null },
    });

    const data = await buildShareResponse(id);
    return res.json(data);
  } catch (err) {
    console.error('Decline share error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await (prisma as any).share.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Partage introuvable' });
    if (existing.owner_user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const body = req.body as Partial<ShareBody>;

    if (body.permission !== undefined && body.permission !== 'read' && body.permission !== 'write') {
      return res.status(400).json({ error: 'Niveau d\'accès invalide' });
    }

    if (body.permission !== undefined) {
      await (prisma as any).share.update({ where: { id }, data: { permission: body.permission } });
    }

    if (body.class_ids !== undefined) {
      for (const classId of body.class_ids) {
        const cls = await (prisma as any).class.findUnique({ where: { id: classId } });
        if (!cls || cls.user_id !== req.user!.userId) {
          return res.status(403).json({ error: 'Vous ne pouvez pas partager une classe qui ne vous appartient pas' });
        }
      }
      await (prisma as any).shareClass.deleteMany({ where: { share_id: id } });
      for (const classId of body.class_ids) {
        await (prisma as any).shareClass.create({
          data: { share_id: id, class_id: classId },
        });
      }
    }

    const data = await buildShareResponse(id);
    return res.json(data);
  } catch (err) {
    console.error('Update share error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await (prisma as any).share.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Partage introuvable' });
    if (existing.owner_user_id !== req.user!.userId && existing.recipient_user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await (prisma as any).shareClass.deleteMany({ where: { share_id: id } });
    await (prisma as any).shareModule.deleteMany({ where: { share_id: id } });
    await (prisma as any).share.delete({ where: { id } });

    return res.json({ message: 'Partage supprimé avec succès' });
  } catch (err) {
    console.error('Delete share error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
