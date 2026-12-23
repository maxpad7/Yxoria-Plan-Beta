import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    // YP-96B : préférences distinctes pour le compte principal (alias_id = 0)
    // et chaque Alias (alias_id = identifiant réel) — unicité réelle en base.
    const aliasKey = req.aliasAccess ? { user_id_alias_id: { user_id: req.user!.userId, alias_id: req.aliasAccess.aliasId } } : { user_id_alias_id: { user_id: req.user!.userId, alias_id: 0 } };
    const pref = await (prisma as any).userPreference.findUnique({
      where: aliasKey,
    });
    if (!pref) {
      return res.json({
        theme: '',
        menu_order: [],
        menu_hidden: [],
        notes_pref: { showDetailedAverages: false, showOverallAverage: false },
        reminders_pref: { soundEnabled: true, repeatCount: 3 },
        backup_pref: null,
        active_school_year_id: null,
        is_specialist: false,
      });
    }
    return res.json(pref);
  } catch (err) {
    console.error('Get user preferences error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/', async (req: AuthedRequest, res: Response) => {
  try {
    const { theme, menu_order, menu_hidden, notes_pref, reminders_pref, backup_pref, active_school_year_id, is_specialist } = req.body as {
      theme?: string;
      menu_order?: unknown;
      menu_hidden?: unknown;
      notes_pref?: unknown;
      reminders_pref?: unknown;
      backup_pref?: unknown;
      active_school_year_id?: number | null;
      is_specialist?: boolean;
    };

    const data: Record<string, unknown> = {};
    if (theme !== undefined) data.theme = theme;
    if (menu_order !== undefined) data.menu_order = menu_order as never;
    if (menu_hidden !== undefined) data.menu_hidden = menu_hidden as never;
    if (notes_pref !== undefined) data.notes_pref = notes_pref as never;
    if (reminders_pref !== undefined) data.reminders_pref = reminders_pref as never;
    if (backup_pref !== undefined) data.backup_pref = backup_pref as never;
    if (active_school_year_id !== undefined) data.active_school_year_id = active_school_year_id;
    if (is_specialist !== undefined) data.is_specialist = is_specialist;

    // Complément YP-37 : un Alias ne peut pas modifier les paramètres du propriétaire
    // (année scolaire active, mode spécialisé). L'affichage personnel reste possible.
    if (req.aliasAccess) {
      delete data.active_school_year_id;
      delete data.is_specialist;
    }

    // YP-96B : clé composite user_id + alias_id (sentinelle 0 = compte principal).
    const aliasKey = req.aliasAccess ? { user_id_alias_id: { user_id: req.user!.userId, alias_id: req.aliasAccess.aliasId } } : { user_id_alias_id: { user_id: req.user!.userId, alias_id: 0 } };
    const pref = await (prisma as any).userPreference.upsert({
      where: aliasKey,
      create: {
        user_id: req.user!.userId,
        alias_id: req.aliasAccess ? req.aliasAccess.aliasId : 0,
        theme: (theme as string) ?? '',
        menu_order: (menu_order as never) ?? [],
        menu_hidden: (menu_hidden as never) ?? [],
        notes_pref: (notes_pref as never) ?? {},
        reminders_pref: (reminders_pref as never) ?? {},
        ...(backup_pref !== undefined && { backup_pref }),
        ...(active_school_year_id !== undefined && { active_school_year_id }),
        ...(is_specialist !== undefined && { is_specialist }),
      },
      update: data,
    });

    return res.json(pref);
  } catch (err) {
    console.error('Save user preferences error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
