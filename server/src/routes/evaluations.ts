import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { hasSharedAccess, getVisibleClassIds } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface EvaluationBody {
  school_year_id?: number | null;
  class_id?: number;
  title?: string;
  discipline?: string;
  custom_discipline?: string;
  evaluation_type?: string;
  evaluation_date?: string;
  coefficient?: number;
  semester?: number;
  remarks?: string;
}

interface GradeBody {
  grades?: { student_id: number; score: number; appreciation?: string; remark?: string; status?: string; adapted?: boolean }[];
}

async function withGrades(ev: Record<string, unknown>): Promise<Record<string, unknown>> {
  const grades = await prisma.grade.findMany({ where: { evaluation_id: ev.id as number } });
  return { ...ev, grades };
}

async function withGradesAll(evs: Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
  return Promise.all(evs.map(withGrades));
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;

    // YP-78A : lecture collaborative — toutes les données des classes visibles,
    // quel que soit leur créateur. Les lignes sans classe (class_id = null)
    // restent individuelles.
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, schoolYearId, req.aliasAccess ?? null);

    let merged: Record<string, unknown>[] = [];
    if (visibleClassIds.length > 0) {
      const classWhere: Record<string, unknown> = { class_id: { in: visibleClassIds } };
      if (classId !== undefined) classWhere.class_id = classId;

      const [classEvaluations, personalEvaluations] = await Promise.all([
        prisma.evaluation.findMany({ where: classWhere as any, orderBy: { evaluation_date: 'desc' } }),
        prisma.evaluation.findMany({
          where: {
            user_id: req.user!.userId,
            class_id: null,
            ...(schoolYearId !== undefined && { school_year_id: schoolYearId }),
          } as any,
          orderBy: { evaluation_date: 'desc' },
        }),
      ]);
      merged = [...classEvaluations, ...personalEvaluations] as unknown as Record<string, unknown>[];
    } else {
      // Aucune classe visible : uniquement les lignes personnelles (class_id = null).
      const personalOnly = await prisma.evaluation.findMany({
        where: {
          user_id: req.user!.userId,
          class_id: null,
          ...(schoolYearId !== undefined && { school_year_id: schoolYearId }),
        } as any,
        orderBy: { evaluation_date: 'desc' },
      });
      merged = personalOnly as unknown as Record<string, unknown>[];
    }

    return res.json(await withGradesAll(merged));
  } catch (err) {
    console.error('Get evaluations error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as EvaluationBody & GradeBody;

    if (!body.title || !body.class_id || !body.evaluation_date) {
      return res.status(400).json({ error: 'Titre, classe et date sont obligatoires' });
    }
    if (!body.discipline) {
      return res.status(400).json({ error: 'La discipline est obligatoire' });
    }

    if (!aliasCanAccessClass(req.aliasAccess ?? null, body.class_id)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }

    const evaluation = await prisma.evaluation.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        class_id: body.class_id,
        title: body.title,
        discipline: body.discipline ?? '',
        custom_discipline: body.custom_discipline ?? '',
        evaluation_type: body.evaluation_type ?? 'summative',
        evaluation_date: body.evaluation_date,
        coefficient: body.coefficient ?? 1,
        semester: body.semester ?? 1,
        remarks: body.remarks ?? '',
      },
    });

    if (body.grades && body.grades.length > 0) {
      for (const g of body.grades) {
        await prisma.grade.create({
          data: { evaluation_id: evaluation.id, student_id: g.student_id, score: g.score, appreciation: g.appreciation ?? '', remark: g.remark ?? '', status: g.status ?? 'graded', adapted: g.adapted ?? false },
        });
      }
    }

    const refreshed = await prisma.evaluation.findUnique({ where: { id: evaluation.id } });
    return res.status(201).json(await withGrades(refreshed as unknown as Record<string, unknown>));
  } catch (err) {
    console.error('Create evaluation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.evaluation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Évaluation introuvable' });
    const canEdit = (existing.user_id === req.user!.userId || (existing.class_id !== null && await hasSharedAccess(req.user!.userId, existing.class_id, 'write')))
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)
      && aliasCanAccessClass(req.aliasAccess ?? null, (req.body as EvaluationBody).class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as EvaluationBody;

    const updated = await prisma.evaluation.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.discipline !== undefined && { discipline: body.discipline }),
        ...(body.custom_discipline !== undefined && { custom_discipline: body.custom_discipline }),
        ...(body.evaluation_type !== undefined && { evaluation_type: body.evaluation_type }),
        ...(body.evaluation_date !== undefined && { evaluation_date: body.evaluation_date }),
        ...(body.coefficient !== undefined && { coefficient: body.coefficient }),
        ...(body.semester !== undefined && { semester: body.semester }),
        ...(body.remarks !== undefined && { remarks: body.remarks }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
      },
    });

    return res.json(await withGrades(updated as unknown as Record<string, unknown>));
  } catch (err) {
    console.error('Update evaluation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/:id/grades', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.evaluation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Évaluation introuvable' });
    const canEdit = (existing.user_id === req.user!.userId || (existing.class_id !== null && await hasSharedAccess(req.user!.userId, existing.class_id, 'write')))
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const { grades } = req.body as GradeBody;
    if (!grades || !Array.isArray(grades)) {
      return res.status(400).json({ error: 'Notes manquantes' });
    }

    for (const g of grades) {
      const existingGrade = await prisma.grade.findUnique({
        where: { evaluation_id_student_id: { evaluation_id: id, student_id: g.student_id } },
      });
      if (existingGrade) {
        await prisma.grade.update({ where: { id: existingGrade.id }, data: { score: g.score, appreciation: g.appreciation ?? '', remark: g.remark ?? '', status: g.status ?? 'graded', adapted: g.adapted ?? false } });
      } else {
        await prisma.grade.create({ data: { evaluation_id: id, student_id: g.student_id, score: g.score, appreciation: g.appreciation ?? '', remark: g.remark ?? '', status: g.status ?? 'graded', adapted: g.adapted ?? false } });
      }
    }

    const refreshed = await prisma.evaluation.findUnique({ where: { id } });
    return res.json(await withGrades(refreshed as unknown as Record<string, unknown>));
  } catch (err) {
    console.error('Save grades error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.evaluation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Évaluation introuvable' });
    const canEdit = (existing.user_id === req.user!.userId || (existing.class_id !== null && await hasSharedAccess(req.user!.userId, existing.class_id, 'write')))
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.grade.deleteMany({ where: { evaluation_id: id } });
    await prisma.compensation.deleteMany({ where: { evaluation_id: id } });
    await prisma.evaluation.delete({ where: { id } });
    return res.json({ message: 'Évaluation supprimée avec succès' });
  } catch (err) {
    console.error('Delete evaluation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
