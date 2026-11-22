import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { resolveAliasAccess, isAliasExpired } from '../lib/alias-access.js';

// YP — Assistant de remplacement, Phase 8 : compte-rendu de remplacement.
// Le remplaçant (Alias) rédige un compte-rendu adressé au titulaire (propriétaire
// de l'Alias). Dérogation unique et cantonnée à cette table : un Alias lecture
// seule peut créer/modifier son compte-rendu, via une garde dédiée ci-dessous —
// le middleware global et les règles existantes restent inchangés.

const router = Router();

router.use(authMiddleware);

interface ReportBody {
  report_date?: string;
  summary?: string;
  important_info?: string;
}

// Résout la session Alias courante avec les mêmes règles que partout ailleurs
// (actif, non expiré, session valide) — retourne null si pas de session Alias.
async function resolveAlias(req: AuthedRequest) {
  const access = await resolveAliasAccess(req);
  if (!access) return null;
  const aliasIdHeader = req.headers['x-alias-id'];
  const aliasId = typeof aliasIdHeader === 'string' ? parseInt(aliasIdHeader, 10) : NaN;
  if (!Number.isFinite(aliasId)) return null;
  const alias = await (prisma as any).userAlias.findUnique({ where: { id: aliasId } });
  if (!alias || !alias.is_active || isAliasExpired(alias)) return null;
  return { access, alias };
}

// Titulaire : tous les comptes-rendus adressés à son compte.
// Alias : uniquement les siens.
router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const aliasSession = await resolveAlias(req);
    if (aliasSession) {
      const reports = await (prisma as any).replacementReport.findMany({
        where: { owner_user_id: req.user!.userId, alias_id: aliasSession.alias.id },
        orderBy: { report_date: 'desc' },
      });
      return res.json(reports);
    }
    const reports = await (prisma as any).replacementReport.findMany({
      where: { owner_user_id: req.user!.userId },
      orderBy: { report_date: 'desc' },
    });
    return res.json(reports);
  } catch (err) {
    console.error('Get replacement reports error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Création par l'Alias (autorisé même en lecture seule, garde dédiée).
router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const aliasSession = await resolveAlias(req);
    if (!aliasSession) {
      return res.status(403).json({ error: 'Réservé au compte remplaçant' });
    }
    const body = req.body as ReportBody;
    if (!body.report_date || (!body.summary?.trim() && !body.important_info?.trim())) {
      return res.status(400).json({ error: 'Date et au moins un contenu sont obligatoires' });
    }

    const existing = await (prisma as any).replacementReport.findUnique({
      where: {
        owner_user_id_alias_id_report_date: {
          owner_user_id: req.user!.userId,
          alias_id: aliasSession.alias.id,
          report_date: body.report_date,
        },
      } as never,
    });
    if (existing) {
      return res.status(409).json({ error: 'Un compte-rendu existe déjà pour cette date' });
    }

    const report = await (prisma as any).replacementReport.create({
      data: {
        owner_user_id: req.user!.userId,
        alias_id: aliasSession.alias.id,
        alias_email: aliasSession.alias.email,
        report_date: body.report_date,
        summary: body.summary ?? '',
        important_info: body.important_info ?? '',
      } as never,
    });
    return res.status(201).json(report);
  } catch (err) {
    console.error('Create replacement report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Mise à jour : l'Alias pour ses propres comptes-rendus, le titulaire pour les siens.
router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await (prisma as any).replacementReport.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Compte-rendu introuvable' });
    if (existing.owner_user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const aliasSession = await resolveAlias(req);
    if (aliasSession && existing.alias_id !== aliasSession.alias.id) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }
    // Un Alias lecture seule ne peut modifier que ses propres comptes-rendus —
    // déjà garanti par la vérification alias_id ci-dessus.

    const body = req.body as ReportBody;
    const updated = await (prisma as any).replacementReport.update({
      where: { id } as never,
      data: {
        ...(body.summary !== undefined && { summary: body.summary }),
        ...(body.important_info !== undefined && { important_info: body.important_info }),
      } as never,
    });
    return res.json(updated);
  } catch (err) {
    console.error('Update replacement report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Suppression : titulaire (un Alias ne supprime pas les comptes-rendus).
router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await (prisma as any).replacementReport.findUnique({ where: { id } as never });
    if (!existing) return res.status(404).json({ error: 'Compte-rendu introuvable' });
    if (existing.owner_user_id !== req.user!.userId) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }
    const aliasSession = await resolveAlias(req);
    if (aliasSession) {
      return res.status(403).json({ error: 'Action réservée au titulaire' });
    }

    await (prisma as any).replacementReport.delete({ where: { id } as never });
    return res.json({ message: 'Compte-rendu supprimé' });
  } catch (err) {
    console.error('Delete replacement report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
