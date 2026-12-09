import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface ObservationBody {
  school_year_id?: number | null;
  class_id?: number | null;
  student_id?: number;
  discipline?: string;
  custom_discipline?: string;
  observation_date?: string;
  start_time?: string;
  end_time?: string;
  per_objectives?: string[];
  operational_objectives?: string;
  transversal_capability?: string;
  custom_capability?: string;
  validation?: string;
  observation_text?: string;
  written_by?: string;
  present_people?: string;
  important_for_replacement?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const discipline = req.query.discipline as string | undefined;
    const validation = req.query.validation as string | undefined;

    // YP-78B : lecture collaborative — toutes les données des classes visibles,
    // quel que soit leur créateur. Les lignes sans classe (class_id = null)
    // restent individuelles.
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, schoolYearId, req.aliasAccess ?? null);

    // YP-86J : plus de filtre par année sur les lignes de données — le filtrage
    // par année reste assuré par les classes visibles (propres ou partagées).
    const classWhere: Record<string, unknown> = { class_id: { in: visibleClassIds } };
    if (classId !== undefined) classWhere.class_id = classId;
    if (studentId !== undefined) classWhere.student_id = studentId;
    if (discipline) classWhere.discipline = discipline;
    if (validation) classWhere.validation = validation;

    const personalWhere: Record<string, unknown> = { user_id: req.user!.userId, class_id: null };
    if (schoolYearId !== undefined) personalWhere.school_year_id = schoolYearId;
    if (studentId !== undefined) personalWhere.student_id = studentId;
    if (discipline) personalWhere.discipline = discipline;
    if (validation) personalWhere.validation = validation;

    const [classObservations, personalObservations] = await Promise.all([
      visibleClassIds.length > 0
        ? prisma.observation.findMany({ where: classWhere as any, orderBy: { observation_date: 'desc' } })
        : Promise.resolve([] as unknown as Awaited<ReturnType<typeof prisma.observation.findMany>>),
      prisma.observation.findMany({ where: personalWhere as any, orderBy: { observation_date: 'desc' } }),
    ]);

    return res.json([...classObservations, ...personalObservations]);
  } catch (err) {
    console.error('Get observations error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as ObservationBody;

    if (!body.student_id || !body.observation_date) {
      return res.status(400).json({ error: 'Élève et date sont obligatoires' });
    }

    // YP-86D : créer dans une classe (la sienne ou partagée) exige la permission write
    if (body.class_id != null) {
      if (!aliasCanAccessClass(req.aliasAccess ?? null, body.class_id)) {
        return res.status(403).json({ error: 'Classe non autorisée' });
      }
      if (!(await canManageClassRecord(req.user!.userId, body.class_id, req.user!.userId, 'write'))) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    }

    const observation = await prisma.observation.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        class_id: body.class_id ?? null,
        student_id: body.student_id,
        discipline: body.discipline ?? '',
        custom_discipline: body.custom_discipline ?? '',
        observation_date: body.observation_date,
        start_time: body.start_time ?? '',
        end_time: body.end_time ?? '',
        per_objectives: (body.per_objectives ?? []) as never,
        operational_objectives: body.operational_objectives ?? '',
        transversal_capability: body.transversal_capability ?? '',
        custom_capability: body.custom_capability ?? '',
        validation: body.validation ?? '',
        observation_text: body.observation_text ?? '',
        written_by: body.written_by ?? '',
        present_people: body.present_people ?? '',
        important_for_replacement: body.important_for_replacement ?? false,
      },
    });

    return res.status(201).json(observation);
  } catch (err) {
    console.error('Create observation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.observation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Observation introuvable' });
    const canEdit = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)
      && aliasCanAccessClass(req.aliasAccess ?? null, (req.body as ObservationBody).class_id ?? null);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as ObservationBody;

    const updated = await prisma.observation.update({
      where: { id },
      data: {
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.student_id !== undefined && { student_id: body.student_id }),
        ...(body.discipline !== undefined && { discipline: body.discipline }),
        ...(body.custom_discipline !== undefined && { custom_discipline: body.custom_discipline }),
        ...(body.observation_date !== undefined && { observation_date: body.observation_date }),
        ...(body.start_time !== undefined && { start_time: body.start_time }),
        ...(body.end_time !== undefined && { end_time: body.end_time }),
        ...(body.per_objectives !== undefined && { per_objectives: body.per_objectives as never }),
        ...(body.operational_objectives !== undefined && { operational_objectives: body.operational_objectives }),
        ...(body.transversal_capability !== undefined && { transversal_capability: body.transversal_capability }),
        ...(body.custom_capability !== undefined && { custom_capability: body.custom_capability }),
        ...(body.validation !== undefined && { validation: body.validation }),
        ...(body.observation_text !== undefined && { observation_text: body.observation_text }),
        ...(body.written_by !== undefined && { written_by: body.written_by }),
        ...(body.present_people !== undefined && { present_people: body.present_people }),
        ...(body.important_for_replacement !== undefined && { important_for_replacement: body.important_for_replacement }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update observation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.observation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Observation introuvable' });
    const canDelete = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id);
    if (!canDelete) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.observation.delete({ where: { id } });
    return res.json({ message: 'Observation supprimée avec succès' });
  } catch (err) {
    console.error('Delete observation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
