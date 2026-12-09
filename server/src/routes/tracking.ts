import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface TrackingBody {
  school_year_id?: number | null;
  class_id?: number | null;
  student_id?: number;
  student_ids?: number[];
  title?: string;
  description?: string;
  tracking_date?: string;
  status?: string;
  custom_status_label?: string;
  source?: string;
  source_homework_id?: number | null;
  discipline?: string;
  custom_discipline?: string;
  per_objectives?: string[];
  operational_objectives?: string;
  written_by?: string;
  present_people?: string;
  important_for_replacement?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const status = req.query.status as string | undefined;
    const source = req.query.source as string | undefined;

    // YP-78B : lecture collaborative — toutes les données des classes visibles,
    // quel que soit leur créateur. Les lignes sans classe (class_id = null)
    // restent individuelles.
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, schoolYearId, req.aliasAccess ?? null);

    // YP-86J : plus de filtre par année sur les lignes de données — le filtrage
    // par année reste assuré par les classes visibles (propres ou partagées).
    const classWhere: Record<string, unknown> = { class_id: { in: visibleClassIds } };
    if (classId !== undefined) classWhere.class_id = classId;
    if (studentId !== undefined) classWhere.student_id = studentId;
    if (status) classWhere.status = status;
    if (source) classWhere.source = source;

    const personalWhere: Record<string, unknown> = { user_id: req.user!.userId, class_id: null };
    if (schoolYearId !== undefined) personalWhere.school_year_id = schoolYearId;
    if (studentId !== undefined) personalWhere.student_id = studentId;
    if (status) personalWhere.status = status;
    if (source) personalWhere.source = source;

    const [classTrackings, personalTrackings] = await Promise.all([
      visibleClassIds.length > 0
        ? prisma.tracking.findMany({ where: classWhere as any, orderBy: { tracking_date: 'desc' } })
        : Promise.resolve([] as any[]),
      prisma.tracking.findMany({ where: personalWhere as any, orderBy: { tracking_date: 'desc' } }),
    ]);

    return res.json([...classTrackings, ...personalTrackings]);
  } catch (err) {
    console.error('Get trackings error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as TrackingBody;

    // YP-86D : créer dans une classe (la sienne ou partagée) exige la permission write
    if (body.class_id != null) {
      if (!aliasCanAccessClass(req.aliasAccess ?? null, body.class_id)) {
        return res.status(403).json({ error: 'Classe non autorisée' });
      }
      if (!(await canManageClassRecord(req.user!.userId, body.class_id, req.user!.userId, 'write'))) {
        return res.status(403).json({ error: 'Accès non autorisé' });
      }
    }

    // Batch creation: student_ids array
    if (body.student_ids && body.student_ids.length > 0) {
      if (!body.tracking_date) {
        return res.status(400).json({ error: 'La date est obligatoire' });
      }
      const created: unknown[] = [];
      for (const sid of body.student_ids) {
        const tracking = await prisma.tracking.create({
          data: {
            user_id: req.user!.userId,
            school_year_id: body.school_year_id ?? null,
            class_id: body.class_id ?? null,
            student_id: sid,
            title: body.title ?? '',
            description: body.description ?? '',
            tracking_date: body.tracking_date,
            status: body.status ?? 'not_started',
            custom_status_label: body.custom_status_label ?? '',
            source: body.source ?? 'manual',
            source_homework_id: body.source_homework_id ?? null,
            discipline: body.discipline ?? '',
            custom_discipline: body.custom_discipline ?? '',
            per_objectives: (body.per_objectives ?? []) as never,
            operational_objectives: body.operational_objectives ?? '',
            written_by: body.written_by ?? '',
            present_people: body.present_people ?? '',
            important_for_replacement: body.important_for_replacement ?? false,
          },
        });
        created.push(tracking);
      }
      return res.status(201).json(created);
    }

    if (!body.student_id || !body.tracking_date) {
      return res.status(400).json({ error: 'Élève et date sont obligatoires' });
    }

    const tracking = await prisma.tracking.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        class_id: body.class_id ?? null,
        student_id: body.student_id,
        title: body.title ?? '',
        description: body.description ?? '',
        tracking_date: body.tracking_date,
        status: body.status ?? 'not_started',
        custom_status_label: body.custom_status_label ?? '',
        source: body.source ?? 'manual',
        source_homework_id: body.source_homework_id ?? null,
        discipline: body.discipline ?? '',
        custom_discipline: body.custom_discipline ?? '',
        per_objectives: (body.per_objectives ?? []) as never,
        operational_objectives: body.operational_objectives ?? '',
        written_by: body.written_by ?? '',
        present_people: body.present_people ?? '',
        important_for_replacement: body.important_for_replacement ?? false,
      },
    });

    return res.status(201).json(tracking);
  } catch (err) {
    console.error('Create tracking error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.tracking.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Suivi introuvable' });
    const canEdit = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)
      && aliasCanAccessClass(req.aliasAccess ?? null, (req.body as TrackingBody).class_id ?? null);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as TrackingBody;

    const updated = await prisma.tracking.update({
      where: { id },
      data: {
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.student_id !== undefined && { student_id: body.student_id }),
        ...(body.title !== undefined && { title: body.title }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.tracking_date !== undefined && { tracking_date: body.tracking_date }),
        ...(body.status !== undefined && { status: body.status }),
        ...(body.custom_status_label !== undefined && { custom_status_label: body.custom_status_label }),
        ...(body.source !== undefined && { source: body.source }),
        ...(body.source_homework_id !== undefined && { source_homework_id: body.source_homework_id }),
        ...(body.discipline !== undefined && { discipline: body.discipline }),
        ...(body.custom_discipline !== undefined && { custom_discipline: body.custom_discipline }),
        ...(body.per_objectives !== undefined && { per_objectives: body.per_objectives as never }),
        ...(body.operational_objectives !== undefined && { operational_objectives: body.operational_objectives }),
        ...(body.written_by !== undefined && { written_by: body.written_by }),
        ...(body.present_people !== undefined && { present_people: body.present_people }),
        ...(body.important_for_replacement !== undefined && { important_for_replacement: body.important_for_replacement }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update tracking error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.tracking.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Suivi introuvable' });
    const canEdit = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.tracking.delete({ where: { id } });
    return res.json({ message: 'Suivi supprimé avec succès' });
  } catch (err) {
    console.error('Delete tracking error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
