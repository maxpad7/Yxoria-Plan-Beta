import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getInterviewClassAccesses, accessForInterview } from '../lib/interview-access.js';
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

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const classAccesses = await getInterviewClassAccesses(req.user!.userId);

    const ownWhere: { user_id: number; student_id?: number } = { user_id: req.user!.userId };
    if (studentId !== undefined) ownWhere.student_id = studentId;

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

    const ownIds = new Set(own.map((i: { id: number }) => i.id));
    const merged = [
      ...own,
      ...(shared as (typeof own)[number][]).filter((i: { id: number }) => !ownIds.has(i.id)),
    ];

    return res.json(
      merged.map((i) => {
        const access = accessForInterview(req.user!.userId, i, classAccesses);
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
    let fullAccess = targetClassId !== null && classAccesses.get(targetClassId) === 'full';
    if (!fullAccess && targetClassId !== null) {
      const targetClass = await prisma.class.findUnique({ where: { id: targetClassId } });
      fullAccess = targetClass?.user_id === req.user!.userId;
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

    const classAccesses = await getInterviewClassAccesses(req.user!.userId);
    if (accessForInterview(req.user!.userId, existing, classAccesses) !== 'full' || !aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)) {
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

    const classAccesses = await getInterviewClassAccesses(req.user!.userId);
    if (accessForInterview(req.user!.userId, existing, classAccesses) !== 'full' || !aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)) {
      return res.status(403).json({ error: 'Seuls les titulaires de la classe peuvent supprimer cet entretien' });
    }

    await prisma.interview.delete({ where: { id } });
    return res.json({ message: 'Entretien supprimé avec succès' });
  } catch (err) {
    console.error('Delete interview error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
