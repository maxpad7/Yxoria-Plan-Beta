import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface CapabilityReportBody {
  school_year_id?: number | null;
  student_id?: number;
  semester?: number;
  report_date?: string;
  title?: string;
  author?: string;
  communication?: string;
  collaboration?: string;
  critical_thinking?: string;
  creative_thinking?: string;
  reflective_approach?: string;
  learning_strategies?: string;
}

/**
 * YP-86D : l'élève doit exister et sa classe doit être accessible par
 * l'utilisateur (classe à lui OU partage write) — corrige l'incohérence où un
 * invité pouvait modifier un bilan mais pas en créer.
 */
async function verifyStudentAccess(studentId: number, userId: number) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) return null;
  const canAccess = await canManageClassRecord(userId, student.class_id, userId, 'write');
  if (!canAccess) return null;
  return student;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;

    // YP-78C : les bilans n'ont pas de class_id — lecture par les élèves des
    // classes visibles (propres + partagées), sans filtre user sur les lignes.
    // Un élève d'une classe non partagée reste individuel.
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, schoolYearId, req.aliasAccess ?? null);
    const visibleStudents = visibleClassIds.length > 0
      ? await prisma.student.findMany({ where: { class_id: { in: visibleClassIds } } as any, select: { id: true } })
      : [];
    const visibleStudentIds = visibleStudents.map((s: { id: number }) => s.id);

    const where: Record<string, unknown> = { student_id: { in: visibleStudentIds } };
    if (studentId !== undefined) where.student_id = studentId;
    if (schoolYearId !== undefined) where.school_year_id = schoolYearId;

    const reports = visibleStudentIds.length > 0
      ? await prisma.studentCapabilityReport.findMany({ where: where as any })
      : [];

    return res.json(reports);
  } catch (err) {
    console.error('Get capability reports error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as CapabilityReportBody;
    if (!body.student_id) {
      return res.status(400).json({ error: 'Élève requis' });
    }
    const semester = body.semester === 2 ? 2 : 1;
    if (!body.report_date) {
      return res.status(400).json({ error: 'Date du bilan requise' });
    }

    const student = await verifyStudentAccess(body.student_id, req.user!.userId);
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });

    // YP-86D : créer un bilan exige write sur la classe de l'élève (propriétaire ou partage)
    if (!aliasCanAccessClass(req.aliasAccess ?? null, student.class_id)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }

    const report = await prisma.studentCapabilityReport.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        student_id: body.student_id,
        semester,
        report_date: body.report_date,
        title: body.title ?? '',
        author: body.author ?? '',
        communication: body.communication ?? '',
        collaboration: body.collaboration ?? '',
        critical_thinking: body.critical_thinking ?? '',
        creative_thinking: body.creative_thinking ?? '',
        reflective_approach: body.reflective_approach ?? '',
        learning_strategies: body.learning_strategies ?? '',
      },
    });
    return res.status(201).json(report);
  } catch (err) {
    console.error('Create capability report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.studentCapabilityReport.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Bilan introuvable' });
    const student = await prisma.student.findUnique({ where: { id: existing.student_id } });
    const canEdit = student !== null && await canManageClassRecord(req.user!.userId, student.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, student.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as CapabilityReportBody;
    const updated = await prisma.studentCapabilityReport.update({
      where: { id },
      data: {
        ...(body.semester !== undefined && { semester: body.semester === 2 ? 2 : 1 }),
        ...(body.report_date !== undefined && { report_date: body.report_date }),
        ...(body.title !== undefined && { title: body.title }),
        ...(body.author !== undefined && { author: body.author }),
        ...(body.communication !== undefined && { communication: body.communication }),
        ...(body.collaboration !== undefined && { collaboration: body.collaboration }),
        ...(body.critical_thinking !== undefined && { critical_thinking: body.critical_thinking }),
        ...(body.creative_thinking !== undefined && { creative_thinking: body.creative_thinking }),
        ...(body.reflective_approach !== undefined && { reflective_approach: body.reflective_approach }),
        ...(body.learning_strategies !== undefined && { learning_strategies: body.learning_strategies }),
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
      },
    });
    return res.json(updated);
  } catch (err) {
    console.error('Update capability report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.studentCapabilityReport.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Bilan introuvable' });
    const student = await prisma.student.findUnique({ where: { id: existing.student_id } });
    const canEdit = student !== null && await canManageClassRecord(req.user!.userId, student.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, student.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.studentCapabilityReport.delete({ where: { id } });
    return res.json({ message: 'Bilan supprimé avec succès' });
  } catch (err) {
    console.error('Delete capability report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
