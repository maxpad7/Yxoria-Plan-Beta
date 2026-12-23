import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getInterviewClassAccesses, accessForInterview, maxAccess, type InterviewAccess } from '../lib/interview-access.js';
import { getVisibleClassIds, canManageClassRecord, getAccessibleShares } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface InterviewBody {
  student_id?: number;
  class_id?: number | null;
  interview_date?: string;
  interview_time?: string;
  main_subject?: string;
  present_people?: string;
  purposes?: string;
  report?: string;
  important_for_replacement?: boolean;
}

// YP-89B : accès combiné = équipe de classe (existante, inchangée) OU partage.
// Partage read → au moins 'view' ; partage write → 'full' (règle des autres
// modules : propriétaire OU permission write). Le meilleur droit gagne.
function combineWithShare(teamAccess: InterviewAccess | undefined, sharePermission: 'read' | 'write' | null): InterviewAccess {
  if (sharePermission === 'write') return maxAccess(teamAccess ?? 'none', 'full');
  if (sharePermission === 'read') return maxAccess(teamAccess ?? 'none', 'view');
  return teamAccess ?? 'none';
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const classAccesses = await getInterviewClassAccesses(req.user!.userId);
    // YP-89B : meilleure permission de partage par classe (une seule requête)
    const sharePermByClass = new Map<number, 'read' | 'write'>();
    for (const s of await getAccessibleShares(req.user!.userId, undefined)) {
      for (const cid of s.class_ids) {
        if (s.permission === 'write' || sharePermByClass.get(cid) !== 'write') sharePermByClass.set(cid, s.permission);
      }
    }

    const ownWhere: { user_id: number; student_id?: number } = { user_id: req.user!.userId };
    if (studentId !== undefined) ownWhere.student_id = studentId;

    // YP-95A : identifiants des classes propres de l'utilisateur.
    const ownClassUserIds = new Set<number>(
      (await (prisma as any).class.findMany({
        where: { user_id: req.user!.userId },
        select: { id: true },
      })).map((c: { id: number }) => c.id),
    );

    const ownRaw = await prisma.interview.findMany({
      where: ownWhere,
      orderBy: [{ interview_date: 'desc' }, { id: 'desc' }] as never,
    });
    // YP-37 Phase 3 : entretiens d'une classe non autorisée masqués pour l'Alias.
    const own = ownRaw.filter((i: any) => aliasCanAccessClass(req.aliasAccess ?? null, i.class_id));

    // Entretiens des classes où l'utilisateur est membre d'équipe (consultation)
    const shared: unknown[] = [];
    for (const [classId, access] of classAccesses) {
      if (access === 'none') continue;
      if (!aliasCanAccessClass(req.aliasAccess ?? null, classId)) continue;
      const rows = await prisma.interview.findMany({
        where: { class_id: classId, ...(studentId !== undefined && { student_id: studentId }) } as never,
        orderBy: [{ interview_date: 'desc' }, { id: 'desc' }] as never,
      });
      shared.push(...rows);
    }

    // YP-89B : entretiens des classes visibles via le partage (canal ajouté,
    // l'équipe de classe reste intacte). Aucun filtre d'année sur les lignes
    // (leçon YP-86J) : la visibilité est portée par les classes.
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, undefined, req.aliasAccess ?? null);
    const teamClassIds = new Set(classAccesses.keys());
    for (const classId of visibleClassIds) {
      if (teamClassIds.has(classId)) continue; // déjà récupéré par le canal équipe
      const rows = await prisma.interview.findMany({
        where: { class_id: classId, ...(studentId !== undefined && { student_id: studentId }) } as never,
        orderBy: [{ interview_date: 'desc' }, { id: 'desc' }] as never,
      });
      shared.push(...rows);
    }

    // YP-95A corrigé YP-96 : propriété de la classe = droit complet, aligné sur
    // POST/PUT (canManageClassRecord : cls.user_id === userId donne 'full').
    // YP-95A itérait sur classAccesses.keys() (classes où l'email figure dans
    // une équipe) : un titulaire absent de sa propre équipe voyait can_edit:false
    // sur ses entretiens alors que le PUT les accepte. On promet 'full' pour
    // toutes les classes POSSÉDÉES, présentes ou non dans classAccesses.
    for (const classId of ownClassUserIds) {
      classAccesses.set(classId, 'full');
    }

    const ownIds = new Set(own.map((i: { id: number }) => i.id));
    const merged = [
      ...own,
      ...(shared as (typeof own)[number][]).filter((i: { id: number }) => !ownIds.has(i.id)),
    ];

    return res.json(
      merged.map((i) => {
        // YP-89B : droit effectif = équipe OU partage (le meilleur gagne)
        const access = combineWithShare(
          accessForInterview(req.user!.userId, i, classAccesses),
          i.class_id !== null ? sharePermByClass.get(i.class_id) ?? null : null,
        );
        return {
          ...i,
          can_edit: access === 'full',
          can_comment: access === 'comment' || access === 'full',
        };
      }),
    );
  } catch (err) {
    console.error('Get interviews error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as InterviewBody;
    if (!body.student_id || !body.interview_date) {
      return res.status(400).json({ error: "L'élève et la date sont obligatoires" });
    }

    const student = await prisma.student.findUnique({ where: { id: body.student_id } });
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });

    const classAccesses = await getInterviewClassAccesses(req.user!.userId);
    const targetClassId = body.class_id ?? student.class_id;
    if (!aliasCanAccessClass(req.aliasAccess ?? null, targetClassId)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }
    // Équipe de classe : titulaire = full (comportement existant conservé)
    let fullAccess = targetClassId !== null && classAccesses.get(targetClassId) === 'full';
    if (!fullAccess && targetClassId !== null) {
      const targetClass = await prisma.class.findUnique({ where: { id: targetClassId } });
      fullAccess = targetClass?.user_id === req.user!.userId;
    }
    // YP-89B : partage write accorde aussi la création (règle des autres modules)
    if (!fullAccess && targetClassId !== null) {
      fullAccess = await canManageClassRecord(req.user!.userId, targetClassId, req.user!.userId, 'write');
    }
    if (!fullAccess) {
      return res.status(403).json({ error: 'Seuls les titulaires de la classe peuvent créer un entretien' });
    }

    const interview = await prisma.interview.create({
      data: {
        user_id: req.user!.userId,
        student_id: body.student_id,
        class_id: targetClassId,
        interview_date: body.interview_date,
        interview_time: body.interview_time ?? '',
        main_subject: body.main_subject ?? '',
        present_people: body.present_people ?? '',
        purposes: body.purposes ?? '',
        report: body.report ?? '',
        important_for_replacement: body.important_for_replacement ?? false,
      },
    });

    return res.status(201).json({ ...interview, can_edit: true, can_comment: true });
  } catch (err) {
    console.error('Create interview error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.interview.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Entretien introuvable' });

    // YP-89B : accès combiné équipe + partage, calculé sur la classe de
    // l'entretien existant (le partage write donne le droit de modifier).
    const effective = await effectiveAccess(req.user!.userId, existing.user_id, existing.class_id);
    if (effective !== 'full' || !aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)) {
      return res.status(403).json({ error: 'Seuls les titulaires de la classe peuvent modifier cet entretien' });
    }

    const body = req.body as InterviewBody;

    const updated = await prisma.interview.update({
      where: { id },
      data: {
        ...(body.student_id !== undefined && { student_id: body.student_id }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.interview_date !== undefined && { interview_date: body.interview_date }),
        ...(body.interview_time !== undefined && { interview_time: body.interview_time }),
        ...(body.main_subject !== undefined && { main_subject: body.main_subject }),
        ...(body.present_people !== undefined && { present_people: body.present_people }),
        ...(body.purposes !== undefined && { purposes: body.purposes }),
        ...(body.report !== undefined && { report: body.report }),
        ...(body.important_for_replacement !== undefined && { important_for_replacement: body.important_for_replacement }),
      },
    });

    return res.json({ ...updated, can_edit: true, can_comment: true });
  } catch (err) {
    console.error('Update interview error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.interview.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Entretien introuvable' });

    // YP-89B : accès combiné équipe + partage (le partage write permet de supprimer).
    const effective = await effectiveAccess(req.user!.userId, existing.user_id, existing.class_id);
    if (effective !== 'full' || !aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)) {
      return res.status(403).json({ error: 'Seuls les titulaires de la classe peuvent supprimer cet entretien' });
    }

    await prisma.interview.delete({ where: { id } });
    return res.json({ message: 'Entretien supprimé avec succès' });
  } catch (err) {
    console.error('Delete interview error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// YP-89B : droit effectif sur un entretien = créateur OU équipe OU partage.
async function effectiveAccess(
  userId: number,
  recordUserId: number,
  classId: number | null,
): Promise<InterviewAccess> {
  if (recordUserId === userId) return 'full';
  const classAccesses = await getInterviewClassAccesses(userId);
  let access: InterviewAccess = classId !== null ? classAccesses.get(classId) ?? 'none' : 'none';
  if (classId !== null && access !== 'full') {
    const canWrite = await canManageClassRecord(userId, classId, recordUserId, 'write');
    if (canWrite) access = combineWithShare(access, 'write');
  }
  return access;
}

export default router;
