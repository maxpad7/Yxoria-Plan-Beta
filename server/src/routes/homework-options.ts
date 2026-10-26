import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface FicheOptionsBody {
  class_id?: number;
  week_start?: string;
  parent_remarks?: boolean;
  student_remarks?: boolean;
  teacher_signature?: boolean;
  student_signature?: boolean;
  parent_signature?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const weekStart = req.query.week_start as string | undefined;

    if (!classId || !weekStart) {
      return res.status(400).json({ error: 'class_id et week_start sont obligatoires' });
    }

    const options = await prisma.homeworkFicheOptions.findUnique({
      where: { class_id_week_start: { class_id: classId, week_start: weekStart } },
    });

    return res.json(options);
  } catch (err) {
    console.error('Get fiche options error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as FicheOptionsBody;
    if (!body.class_id || !body.week_start) {
      return res.status(400).json({ error: 'class_id et week_start sont obligatoires' });
    }

    const options = await prisma.homeworkFicheOptions.upsert({
      where: { class_id_week_start: { class_id: body.class_id, week_start: body.week_start } },
      create: {
        user_id: req.user!.userId,
        class_id: body.class_id,
        week_start: body.week_start,
        parent_remarks: body.parent_remarks ?? false,
        student_remarks: body.student_remarks ?? false,
        teacher_signature: body.teacher_signature ?? false,
        student_signature: body.student_signature ?? false,
        parent_signature: body.parent_signature ?? false,
      },
      update: {
        parent_remarks: body.parent_remarks ?? false,
        student_remarks: body.student_remarks ?? false,
        teacher_signature: body.teacher_signature ?? false,
        student_signature: body.student_signature ?? false,
        parent_signature: body.parent_signature ?? false,
      },
    });

    return res.status(201).json(options);
  } catch (err) {
    console.error('Save fiche options error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
