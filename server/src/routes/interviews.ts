import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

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
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const where: { user_id: number; student_id?: number } = { user_id: req.user!.userId };
    if (studentId !== undefined) where.student_id = studentId;

    const interviews = await prisma.interview.findMany({
      where,
      orderBy: [{ interview_date: 'desc' }, { id: 'desc' }] as never,
    });

    return res.json(interviews);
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

    const interview = await prisma.interview.create({
      data: {
        user_id: req.user!.userId,
        student_id: body.student_id,
        class_id: body.class_id ?? student.class_id,
        interview_date: body.interview_date,
        interview_time: body.interview_time ?? '',
        main_subject: body.main_subject ?? '',
        present_people: body.present_people ?? '',
        purposes: body.purposes ?? '',
        report: body.report ?? '',
      },
    });

    return res.status(201).json(interview);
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
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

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
      },
    });

    return res.json(updated);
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
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.interview.delete({ where: { id } });
    return res.json({ message: 'Entretien supprimé avec succès' });
  } catch (err) {
    console.error('Delete interview error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
