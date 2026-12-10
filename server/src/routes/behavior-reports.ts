import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getVisibleClassIds, canManageClassRecord } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

// YP-92B : types de bilan affichés (badge coloré côté client).
const REPORT_TYPES = ['positive', 'watch', 'incident', 'information'];

interface BehaviorReportBody {
  school_year_id?: number | null;
  student_id?: number;
  report_date?: string;
  type?: string;
  content?: string;
  author?: string;
  important_for_replacement?: boolean;
}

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

    // Lecture = élève d'une classe visible (propres + partagées) ; aucun filtre
    // sur school_year_id au niveau des lignes (leçon YP-86J).
    const visibleClassIds = await getVisibleClassIds(req.user!.userId, undefined, req.aliasAccess ?? null);
    const visibleStudents = visibleClassIds.length > 0
      ? await prisma.student.findMany({ where: { class_id: { in: visibleClassIds } } as never, select: { id: true } })
      : [];
    const visibleStudentIds = visibleStudents.map((s: { id: number }) => s.id);

    const where: Record<string, unknown> = { student_id: { in: visibleStudentIds } };
    if (studentId !== undefined) where.student_id = studentId;

    const reports = visibleStudentIds.length > 0
      ? await prisma.behaviorReport.findMany({ where: where as never })
      : [];

    return res.json(reports);
  } catch (err) {
    console.error('Get behavior reports error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as BehaviorReportBody;
    if (!body.student_id) return res.status(400).json({ error: 'Élève requis' });
    if (!body.report_date) return res.status(400).json({ error: 'Date du bilan requise' });
    if (!body.content || !body.content.trim()) return res.status(400).json({ error: 'Contenu du bilan requis' });
    const type = REPORT_TYPES.includes(body.type ?? '') ? body.type! : 'information';

    const student = await verifyStudentAccess(body.student_id, req.user!.userId);
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });
    if (!aliasCanAccessClass(req.aliasAccess ?? null, student.class_id)) {
      return res.status(403).json({ error: 'Classe non autorisée' });
    }

    const report = await prisma.behaviorReport.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        student_id: body.student_id,
        class_id: student.class_id,
        report_date: body.report_date,
        type,
        content: body.content,
        author: body.author ?? '',
        important_for_replacement: body.important_for_replacement ?? false,
      } as never,
    });
    return res.status(201).json(report);
  } catch (err) {
    console.error('Create behavior report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.behaviorReport.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Bilan introuvable' });
    const student = await prisma.student.findUnique({ where: { id: existing.student_id } });
    const canEdit = student !== null && await canManageClassRecord(req.user!.userId, student.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, student.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    const body = req.body as BehaviorReportBody;
    const updated = await prisma.behaviorReport.update({
      where: { id },
      data: {
        ...(body.report_date !== undefined && { report_date: body.report_date }),
        ...(body.type !== undefined && REPORT_TYPES.includes(body.type) && { type: body.type }),
        ...(body.content !== undefined && { content: body.content }),
        ...(body.author !== undefined && { author: body.author }),
        ...(body.important_for_replacement !== undefined && { important_for_replacement: body.important_for_replacement }),
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
      } as never,
    });
    return res.json(updated);
  } catch (err) {
    console.error('Update behavior report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.behaviorReport.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Bilan introuvable' });
    const student = await prisma.student.findUnique({ where: { id: existing.student_id } });
    const canEdit = student !== null && await canManageClassRecord(req.user!.userId, student.class_id, existing.user_id, 'write')
      && aliasCanAccessClass(req.aliasAccess ?? null, student.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.behaviorReport.delete({ where: { id } });
    return res.json({ message: 'Bilan supprimé avec succès' });
  } catch (err) {
    console.error('Delete behavior report error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
