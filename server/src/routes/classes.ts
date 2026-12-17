import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getAccessibleShares } from '../lib/share-helpers.js';
import { aliasFilterClassIds } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface ClassBody {
  name?: string;
  level?: string;
  cycle?: string | null;
  school_year?: string;
  school_year_id?: number | null;
  description?: string;
  archived?: boolean;
  is_primary?: boolean;
  grading_system?: string;
  team?: { role: string; name: string; email?: string; phone?: string; work_days?: string }[];
}

// YP-95 : coordonnées détaillées des membres d'équipe. work_days = jours de
// travail sélectionnables (lun→ven), stocké sous forme de texte stable.
function normalizePhone(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, 30);
}

function normalizeWorkDays(v: unknown): string {
  const allowed = ['lun', 'mar', 'mer', 'jeu', 'ven'];
  if (Array.isArray(v)) {
    const days = v.filter((d): d is string => typeof d === 'string' && allowed.includes(d));
    return Array.from(new Set(days)).join(',').slice(0, 60);
  }
  if (typeof v === 'string') {
    const days = v.split(',').map((d) => d.trim().toLowerCase()).filter((d) => allowed.includes(d));
    return Array.from(new Set(days)).join(',').slice(0, 60);
  }
  return '';
}

// Returns a flat array: own classes + accepted shared classes merged together.
// Shared classes are marked with `shared: true`, owner info, and permission.
router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const where: { user_id: number; school_year_id?: number } = { user_id: req.user!.userId };
    if (schoolYearId !== undefined) where.school_year_id = schoolYearId;

    const ownClasses = await prisma.class.findMany({
      where,
      orderBy: { created_at: 'desc' },
    });

    const ownClassIds = aliasFilterClassIds(req.aliasAccess ?? null, ownClasses.map((c: any) => c.id));
    const visibleOwn = (ownClasses as any[]).filter((c) => ownClassIds.includes(c.id));
    const teamByClass = new Map<number, { role: string; name: string; email: string; phone?: string; work_days?: string }[]>();
    if (ownClassIds.length > 0) {
      const members = await prisma.classTeamMember.findMany({
        where: { user_id: req.user!.userId, class_id: { in: ownClassIds } },
        orderBy: { id: 'asc' },
      } as never);
      for (const m of members as unknown as { class_id: number; role: string; name: string; email: string; phone?: string; work_days?: string }[]) {
        const arr = teamByClass.get(m.class_id) ?? [];
        arr.push({ role: m.role, name: m.name, email: m.email ?? '', phone: m.phone ?? '', work_days: m.work_days ?? '' });
        teamByClass.set(m.class_id, arr);
      }
    }
    const ownWithTeam = (visibleOwn).map((c) => ({ ...c, team: teamByClass.get(c.id) ?? [] }));

    // Only accepted shares matching the active school year
    const shares = await getAccessibleShares(req.user!.userId, schoolYearId ?? undefined);
    if (shares.length === 0) {
      return res.json(ownWithTeam);
    }

    const ownerClassMap = new Map<number, number[]>();
    const permissionByClass = new Map<number, { owner_user_id: number; permission: 'read' | 'write'; share_id: number }>();
    for (const s of shares) {
      const arr = ownerClassMap.get(s.owner_user_id) ?? [];
      for (const cid of s.class_ids) {
        arr.push(cid);
        const existing = permissionByClass.get(cid);
        if (!existing || (s.permission === 'write' && existing.permission === 'read')) {
          permissionByClass.set(cid, { owner_user_id: s.owner_user_id, permission: s.permission, share_id: s.share_id });
        }
      }
      ownerClassMap.set(s.owner_user_id, arr);
    }

    // YP-95 : fiche professionnel des classes partagées — l'équipe est
    // renvoyée comme pour une classe propre (la permission de partage
    // détermine le droit de modification côté interface).
    const teamBySharedClass = new Map<number, { role: string; name: string; email: string; phone: string; work_days: string }[]>();
    const sharedClassEntries: any[] = [];
    for (const [ownerId, classIds] of ownerClassMap) {
      const owner = await (prisma as any).user.findUnique({ where: { id: ownerId } });
      for (const cid of classIds) {
        const meta = permissionByClass.get(cid);
        if (!meta) continue;
        const cls = await prisma.class.findUnique({ where: { id: cid } });
        if (!cls) continue;
        sharedClassEntries.push({
          ...cls,
          is_primary: false,
          shared: true,
          owner_user_id: ownerId,
          owner_name: owner ? `${owner.firstname} ${owner.lastname}` : '—',
          owner_email: owner ? owner.email : '—',
          share_permission: meta.permission,
          share_id: meta.share_id,
          team: teamBySharedClass.get(cid) ?? [],
        });
      }
    }

    // YP-95 : remplissage de l'équipe des classes partagées, après la
    // collecte de leurs identifiants (une seule requête pour toutes).
    const sharedClassIds = sharedClassEntries.map((c) => c.id);
    if (sharedClassIds.length > 0) {
      const members = await prisma.classTeamMember.findMany({
        where: { class_id: { in: sharedClassIds } },
        orderBy: { id: 'asc' },
      } as never);
      for (const m of members as unknown as { class_id: number; role: string; name: string; email: string; phone?: string; work_days?: string }[]) {
        const arr = teamBySharedClass.get(m.class_id) ?? [];
        arr.push({ role: m.role, name: m.name, email: m.email ?? '', phone: m.phone ?? '', work_days: m.work_days ?? '' });
        teamBySharedClass.set(m.class_id, arr);
      }
      for (const entry of sharedClassEntries) {
        entry.team = teamBySharedClass.get(entry.id) ?? [];
      }
    }

    // YP-95 : dédoublonnage des classes partagées déjà visibles en propre.
    const ownIds = new Set(ownClassIds);
    const dedupShared = sharedClassEntries.filter((c) => !ownIds.has(c.id));
    const merged = [...ownWithTeam, ...aliasFilterClassIds(req.aliasAccess ?? null, dedupShared.map((c) => c.id))
      .map((id) => dedupShared.find((c) => c.id === id)!)
      .filter(Boolean)];

    return res.json(merged);
  } catch (err) {
    console.error('Get classes error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    if (req.aliasAccess) {
      return res.status(403).json({ error: 'Action non autorisée pour un compte Alias' });
    }
    const { name, level, cycle, school_year, school_year_id, description, grading_system, team } = req.body as ClassBody;

    if (!name || !level || !school_year) {
      return res.status(400).json({ error: 'Nom, niveau et année scolaire sont obligatoires' });
    }

    const newClass = await prisma.class.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: school_year_id ?? null,
        name,
        level,
        cycle: cycle || null,
        school_year,
        description: description || '',
        archived: false,
        grading_system: grading_system || 'notes_1_6',
      },
    });

    if (Array.isArray(team) && team.length > 0) {
      await prisma.classTeamMember.createMany({
        data: team
          .filter((m) => m && typeof m.role === 'string' && m.role && typeof m.name === 'string' && m.name.trim())
          .map((m) => ({
            user_id: req.user!.userId,
            class_id: newClass.id,
            role: m.role,
            name: m.name.trim(),
            email: (m.email ?? '').trim().toLowerCase(),
            phone: normalizePhone(m.phone),
            work_days: normalizeWorkDays(m.work_days),
          })),
      } as never);
    }

    return res.status(201).json({ ...newClass, team: team ?? [] });
  } catch (err) {
    console.error('Create class error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

async function canModifyClass(userId: number, classId: number): Promise<boolean> {
  const existing = await prisma.class.findUnique({ where: { id: classId } });
  if (!existing) return false;
  return existing.user_id === userId;
}

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }

    if (!(await canModifyClass(req.user!.userId, id))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    if (req.aliasAccess) {
      return res.status(403).json({ error: 'Action non autorisée pour un compte Alias' });
    }

    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Classe introuvable' });
    }

    const { name, level, cycle, school_year, school_year_id, description, archived, is_primary, grading_system, team } = req.body as ClassBody;

    // YP-70 : le système d'évaluation est verrouillé si la classe a déjà des
    // évaluations — on garantit des historiques et moyennes cohérents.
    if (grading_system !== undefined && grading_system !== existing.grading_system) {
      const evalCount = await prisma.evaluation.count({ where: { class_id: id } } as never);
      if (evalCount > 0) {
        return res.status(409).json({ error: "Le système d'évaluation ne peut plus être modifié : cette classe possède déjà des évaluations." });
      }
    }

    // Une seule classe principale par utilisateur : on retire l'étoile des autres avant de la poser.
    if (is_primary === true) {
      await prisma.class.updateMany({
        where: { user_id: req.user!.userId, is_primary: true, id: { not: id } },
        data: { is_primary: false },
      });
    }

    const updated = await prisma.class.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(level !== undefined && { level }),
        ...(cycle !== undefined && { cycle: cycle || null }),
        ...(school_year !== undefined && { school_year }),
        ...(school_year_id !== undefined && { school_year_id }),
        ...(description !== undefined && { description }),
        ...(archived !== undefined && { archived }),
        ...(is_primary !== undefined && { is_primary }),
        ...(grading_system !== undefined && { grading_system }),
      },
    });

    if (Array.isArray(team)) {
      await prisma.classTeamMember.deleteMany({ where: { class_id: id } } as never);
      const validMembers = team
        .filter((m) => m && typeof m.role === 'string' && m.role && typeof m.name === 'string' && m.name.trim());
      if (validMembers.length > 0) {
        await prisma.classTeamMember.createMany({
          data: validMembers.map((m) => ({
            user_id: req.user!.userId,
            class_id: id,
            role: m.role,
            name: m.name.trim(),
            email: (m.email ?? '').trim().toLowerCase(),
            phone: normalizePhone(m.phone),
            work_days: normalizeWorkDays(m.work_days),
          })),
        } as never);
      }
    }

    return res.json(updated);
  } catch (err) {
    console.error('Update class error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }

    if (!(await canModifyClass(req.user!.userId, id))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    if (req.aliasAccess) {
      return res.status(403).json({ error: 'Action non autorisée pour un compte Alias' });
    }

    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Classe introuvable' });
    }

    await prisma.class.delete({ where: { id } });

    return res.json({ message: 'Classe supprimée avec succès' });
  } catch (err) {
    console.error('Delete class error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
