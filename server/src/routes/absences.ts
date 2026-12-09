import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface AbsenceBody {
  school_year_id?: number | null;
  class_id?: number | null;
  student_id?: number;
  absence_date?: string;
  day_period?: string;
  start_time?: string;
  end_time?: string;
  reason?: string;
  custom_reason?: string;
  remarks?: string;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const reason = req.query.reason as string | undefined;
    const absenceDate = req.query.absence_date as string | undefined;

    // YP-78B : lecture collaborative — toutes les données des classes visibles
    // (masque Alias déjà appliqué par getVisibleClassIds), quel que soit leur
    // créateur. Les lignes sans classe (class_id = null) restent individuelles.
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, schoolYearId, req.aliasAccess ?? null);

    // YP-86J : plus de filtre par année sur les lignes de données — le filtrage
    // par année reste assuré par les classes visibles (propres ou partagées).
    const classWhere: Record<string, unknown> = { class_id: { in: visibleClassIds } };
    if (classId !== undefined) classWhere.class_id = classId;
    if (studentId !== undefined) classWhere.student_id = studentId;
    if (reason) classWhere.reason = reason;
    if (absenceDate) classWhere.absence_date = absenceDate;

    const personalWhere: Record<string, unknown> = { user_id: req.user!.userId, class_id: null };
    if (schoolYearId !== undefined) personalWhere.school_year_id = schoolYearId;
    if (studentId !== undefined) personalWhere.student_id = studentId;
    if (reason) personalWhere.reason = reason;
    if (absenceDate) personalWhere.absence_date = absenceDate;

    const [classAbsences, personalAbsences] = await Promise.all([
      visibleClassIds.length > 0
        ? prisma.absence.findMany({ where: classWhere as any, orderBy: { absence_date: 'desc' } })
        : Promise.resolve([] as any[]),
      prisma.absence.findMany({ where: personalWhere as any, orderBy: { absence_date: 'desc' } }),
    ]);

    return res.json([...classAbsences, ...personalAbsences]);
  } catch (err) {
    console.error('Get absences error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as AbsenceBody;

    if (!body.student_id || !body.absence_date) {
      return res.status(400).json({ error: 'Élève et date sont obligatoires' });
    }

    if (!aliasCanAccessClass(req.aliasAccess ?? null, body.class_id ?? null)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }

    // YP-86C : créer dans une classe (la sienne ou partagée) exige la permission write
    if (body.class_id != null && !(await canManageClassRecord(req.user!.userId, body.class_id, req.user!.userId, 'write'))) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const absence = await prisma.absence.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        class_id: body.class_id ?? null,
        student_id: body.student_id,
        absence_date: body.absence_date,
        day_period: body.day_period ?? 'full',
        start_time: body.start_time ?? '',
        end_time: body.end_time ?? '',
        reason: body.reason ?? '',
        custom_reason: body.custom_reason ?? '',
        remarks: body.remarks ?? '',
      },
    });

    return res.status(201).json(absence);
  } catch (err) {
    console.error('Create absence error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.absence.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Absence introuvable' });
    const canEdit = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id)
      && aliasCanAccessClass(req.aliasAccess ?? null, (req.body as AbsenceBody).class_id ?? null);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as AbsenceBody;

    const updated = await prisma.absence.update({
      where: { id },
      data: {
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
        ...(body.class_id !== undefined && { class_id: body.class_id }),
        ...(body.student_id !== undefined && { student_id: body.student_id }),
        ...(body.absence_date !== undefined && { absence_date: body.absence_date }),
        ...(body.day_period !== undefined && { day_period: body.day_period }),
        ...(body.start_time !== undefined && { start_time: body.start_time }),
        ...(body.end_time !== undefined && { end_time: body.end_time }),
        ...(body.reason !== undefined && { reason: body.reason }),
        ...(body.custom_reason !== undefined && { custom_reason: body.custom_reason }),
        ...(body.remarks !== undefined && { remarks: body.remarks }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update absence error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.absence.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Absence introuvable' });
    const canEdit = await canManageClassRecord(req.user!.userId, existing.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, existing.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.absence.delete({ where: { id } });
    return res.json({ message: 'Absence supprimée avec succès' });
  } catch (err) {
    console.error('Delete absence error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
