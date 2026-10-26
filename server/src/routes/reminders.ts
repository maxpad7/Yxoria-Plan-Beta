import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getAccessibleShares, hasSharedAccess } from '../lib/share-helpers.js';

const router = Router();

router.use(authMiddleware);

interface ReminderBody {
  title?: string;
  description?: string;
  reminder_date?: string;
  reminder_time?: string;
  class_id?: number | null;
  schedule_id?: number | null;
  slot_id?: string | null;
  source?: string;
  triggered?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const reminderDate = req.query.reminder_date as string | undefined;

    const where: { user_id: number; class_id?: number; reminder_date?: string } = { user_id: req.user!.userId };
    if (classId !== undefined) where.class_id = classId;
    if (reminderDate) where.reminder_date = reminderDate;

    const ownReminders = await prisma.reminder.findMany({
      where: where as never,
      orderBy: { reminder_date: 'asc' },
    });

    // Shared reminders: from classes the user has access to
    const shares = await getAccessibleShares(req.user!.userId, undefined);
    let sharedReminders: typeof ownReminders = [];
    if (shares.length > 0) {
      const ownerShare = new Map<number, number[]>();
      for (const s of shares) {
        const arr = ownerShare.get(s.owner_user_id) ?? [];
        arr.push(...s.class_ids);
        ownerShare.set(s.owner_user_id, arr);
      }
      for (const [ownerId, clsIds] of ownerShare) {
        const items = await prisma.reminder.findMany({
          where: { user_id: ownerId, class_id: { in: clsIds } } as never,
          orderBy: { reminder_date: 'asc' },
        });
        sharedReminders.push(...items);
      }
    }

    const ownIds = new Set(ownReminders.map((r: any) => r.id));
    const merged = [...ownReminders, ...sharedReminders.filter((r: any) => !ownIds.has(r.id))];
    return res.json(merged);
  } catch (err) {
    console.error('Get reminders error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as ReminderBody;
    if (!body.title || !body.reminder_date) {
      return res.status(400).json({ error: 'Titre et date sont obligatoires' });
    }

    const reminder = await prisma.reminder.create({
      data: {
        user_id: req.user!.userId,
        title: body.title,
        description: body.description ?? '',
        reminder_date: body.reminder_date,
        reminder_time: body.reminder_time ?? '',
        class_id: body.class_id ?? null,
        schedule_id: body.schedule_id ?? null,
        slot_id: body.slot_id ?? null,
        source: body.source ?? 'manual',
        triggered: false,
      } as never,
    });

    return res.status(201).json(reminder);
  } catch (err) {
    console.error('Create reminder error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.reminder.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Rappel introuvable' });

    const canEdit = (existing as any).user_id === req.user!.userId ||
      ((existing as any).class_id !== null && await hasSharedAccess(req.user!.userId, (existing as any).class_id, 'write'));
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as ReminderBody;
    const updated = await prisma.reminder.update({
      where: { id } as never,
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.reminder_date !== undefined && { reminder_date: body.reminder_date }),
        ...(body.reminder_time !== undefined && { reminder_time: body.reminder_time }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.schedule_id !== undefined && { schedule_id: body.schedule_id }),
        ...(body.slot_id !== undefined && { slot_id: body.slot_id }),
        ...(body.source !== undefined && { source: body.source }),
        ...(body.triggered !== undefined && { triggered: body.triggered }),
      } as never,
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update reminder error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.reminder.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Rappel introuvable' });

    const canEdit = (existing as any).user_id === req.user!.userId ||
      ((existing as any).class_id !== null && await hasSharedAccess(req.user!.userId, (existing as any).class_id, 'write'));
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.reminder.delete({ where: { id } as never });
    return res.json({ message: 'Rappel supprimé avec succès' });
  } catch (err) {
    console.error('Delete reminder error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
