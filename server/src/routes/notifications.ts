import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, adminMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

const NOTIFICATION_TYPES = ['info', 'update', 'important'];
const ACADEMY_KEY = 'academy_url';
const DEFAULT_ACADEMY_URL = 'https://academy.yxoria.ch';

interface NotificationBody {
  title?: string;
  message?: string;
  type?: string;
  link?: string | null;
  is_pinned?: boolean;
  is_mandatory?: boolean;
  is_published?: boolean;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function validateLink(link: string | null | undefined): { ok: true; value: string | null } | { ok: false; error: string } {
  if (link === undefined || link === null || link.trim() === '') return { ok: true, value: null };
  const trimmed = link.trim();
  if (!isValidHttpUrl(trimmed)) {
    return { ok: false, error: 'Le lien doit être une URL valide commençant par http:// ou https://' };
  }
  return { ok: true, value: trimmed.slice(0, 500) };
}

// ─── Réglage global : URL Yxoria Academy ─────────────────────────────

router.get('/settings', async (_req: AuthedRequest, res: Response) => {
  try {
    const setting = await (prisma as any).appSetting.findUnique({ where: { setting_key: ACADEMY_KEY } as never });
    return res.json({ academy_url: setting?.setting_value ?? DEFAULT_ACADEMY_URL });
  } catch (err) {
    console.error('Get notification settings error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/settings', adminMiddleware, async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as { academy_url?: string };
    const check = validateLink(body.academy_url);
    if (!check.ok) return res.status(400).json({ error: check.error });

    const value = check.value ?? DEFAULT_ACADEMY_URL;
    const setting = await (prisma as any).appSetting.upsert({
      where: { setting_key: ACADEMY_KEY } as never,
      update: { setting_value: value },
      create: { setting_key: ACADEMY_KEY, setting_value: value },
    });
    return res.json(setting);
  } catch (err) {
    console.error('Update notification settings error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ─── GET : notifications publiées, avec état de lecture personnel ────

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const notifications = await (prisma as any).notification.findMany({
      where: { is_published: true } as never,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }] as never,
    });

    const aliasReq = Boolean(req.headers['x-alias-id']);
    let readIds = new Set<number>();
    if (!aliasReq) {
      const reads = await (prisma as any).notificationRead.findMany({
        where: { user_id: req.user!.userId } as never,
      });
      readIds = new Set(reads.map((r: any) => r.notification_id));
    }

    // Alias : lecture sans suivi persistant → tout est non lu, sans compteur fiable.
    const items = notifications.map((n: any) => ({
      ...n,
      read: aliasReq ? false : readIds.has(n.id),
    }));
    return res.json(items);
  } catch (err) {
    console.error('Get notifications error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ─── Lecture individuelle ────────────────────────────────────────────

router.put('/:id/read', async (req: AuthedRequest, res: Response) => {
  try {
    if (req.headers['x-alias-id'] !== undefined) {
      return res.json({ ok: true });
    }
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });
    await (prisma as any).notificationRead.upsert({
      where: { notification_id_user_id: { notification_id: id, user_id: req.user!.userId } } as never,
      update: {},
      create: { notification_id: id, user_id: req.user!.userId },
    });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Mark notification read error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/read-all', async (req: AuthedRequest, res: Response) => {
  try {
    if (req.headers['x-alias-id'] !== undefined) {
      return res.json({ ok: true });
    }
    const published = await (prisma as any).notification.findMany({
      where: { is_published: true } as never,
      select: { id: true },
    });
    const existing = await (prisma as any).notificationRead.findMany({
      where: { user_id: req.user!.userId } as never,
      select: { notification_id: true },
    });
    const existingIds = new Set(existing.map((r: any) => r.notification_id));
    const toCreate = published
      .map((n: any) => n.id)
      .filter((nid: number) => !existingIds.has(nid));
    if (toCreate.length > 0) {
      await (prisma as any).notificationRead.createMany({
        data: toCreate.map((nid: number) => ({ notification_id: nid, user_id: req.user!.userId })),
      });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('Mark all notifications read error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// ─── Administration CRUD (réservé administrateurs) ───────────────────

router.get('/admin/all', adminMiddleware, async (_req: AuthedRequest, res: Response) => {
  try {
    const notifications = await (prisma as any).notification.findMany({
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }] as never,
    });
    return res.json(notifications);
  } catch (err) {
    console.error('Get all notifications error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', adminMiddleware, async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as NotificationBody;
    if (!body.title?.trim() || !body.message?.trim()) {
      return res.status(400).json({ error: 'Titre et message sont obligatoires' });
    }
    if (body.type && !NOTIFICATION_TYPES.includes(body.type)) {
      return res.status(400).json({ error: 'Type de notification invalide' });
    }
    const linkCheck = validateLink(body.link);
    if (!linkCheck.ok) return res.status(400).json({ error: linkCheck.error });

    const created = await (prisma as any).notification.create({
      data: {
        title: body.title.trim().slice(0, 200),
        message: body.message.trim(),
        type: body.type ?? 'info',
        link: linkCheck.value,
        is_pinned: body.is_pinned ?? false,
        is_mandatory: body.is_mandatory ?? false,
        is_published: body.is_published ?? false,
        author_user_id: req.user!.userId,
      } as never,
    });
    return res.status(201).json(created);
  } catch (err) {
    console.error('Create notification error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', adminMiddleware, async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });
    const existing = await (prisma as any).notification.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Notification introuvable' });

    const body = req.body as NotificationBody;
    if (body.title !== undefined && !body.title.trim()) {
      return res.status(400).json({ error: 'Le titre ne peut pas être vide' });
    }
    if (body.message !== undefined && !body.message.trim()) {
      return res.status(400).json({ error: 'Le message ne peut pas être vide' });
    }
    if (body.type !== undefined && !NOTIFICATION_TYPES.includes(body.type)) {
      return res.status(400).json({ error: 'Type de notification invalide' });
    }
    let linkValue: string | null | undefined;
    if (body.link !== undefined) {
      const linkCheck = validateLink(body.link);
      if (!linkCheck.ok) return res.status(400).json({ error: linkCheck.error });
      linkValue = linkCheck.value;
    }

    const updated = await (prisma as any).notification.update({
      where: { id } as never,
      data: {
        ...(body.title !== undefined && { title: body.title.trim().slice(0, 200) }),
        ...(body.message !== undefined && { message: body.message.trim() }),
        ...(body.type !== undefined && { type: body.type }),
        ...(linkValue !== undefined && { link: linkValue }),
        ...(body.is_pinned !== undefined && { is_pinned: body.is_pinned }),
        ...(body.is_mandatory !== undefined && { is_mandatory: body.is_mandatory }),
        ...(body.is_published !== undefined && { is_published: body.is_published }),
      } as never,
    });
    return res.json(updated);
  } catch (err) {
    console.error('Update notification error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', adminMiddleware, async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });
    const existing = await (prisma as any).notification.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Notification introuvable' });
    await (prisma as any).notification.delete({ where: { id } as never });
    return res.json({ message: 'Notification supprimée' });
  } catch (err) {
    console.error('Delete notification error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
