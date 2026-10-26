import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface StudentWeekBody {
  class_id?: number;
  student_id?: number;
  week_start?: string;
  remarks?: string;
  parent_remarks?: boolean;
  student_remarks?: boolean;
  teacher_signature?: boolean;
  student_signature?: boolean;
  parent_signature?: boolean;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const weekStart = req.query.week_start as string | undefined;

    if (classId && weekStart && studentId) {
      const record = await prisma.homeworkStudentWeek.findUnique({
        where: { class_id_student_id_week_start: { class_id: classId, student_id: studentId, week_start: weekStart } },
      });
      return res.json(record);
    }

    if (classId && weekStart) {
      const records = await prisma.homeworkStudentWeek.findMany({
        where: { class_id: classId, week_start: weekStart },
      });
      return res.json(records);
    }

    return res.status(400).json({ error: 'Paramètres insuffisants' });
  } catch (err) {
    console.error('Get student week error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as StudentWeekBody;
    if (!body.class_id || !body.student_id || !body.week_start) {
      return res.status(400).json({ error: 'class_id, student_id et week_start sont obligatoires' });
    }

    const record = await prisma.homeworkStudentWeek.upsert({
      where: { class_id_student_id_week_start: { class_id: body.class_id, student_id: body.student_id, week_start: body.week_start } },
      create: {
        user_id: req.user!.userId,
        class_id: body.class_id,
        student_id: body.student_id,
        week_start: body.week_start,
        remarks: body.remarks ?? '',
        parent_remarks: body.parent_remarks ?? false,
        student_remarks: body.student_remarks ?? false,
        teacher_signature: body.teacher_signature ?? false,
        student_signature: body.student_signature ?? false,
        parent_signature: body.parent_signature ?? false,
      },
      update: {
        remarks: body.remarks ?? '',
        ...(body.parent_remarks !== undefined && { parent_remarks: body.parent_remarks }),
        ...(body.student_remarks !== undefined && { student_remarks: body.student_remarks }),
        ...(body.teacher_signature !== undefined && { teacher_signature: body.teacher_signature }),
        ...(body.student_signature !== undefined && { student_signature: body.student_signature }),
        ...(body.parent_signature !== undefined && { parent_signature: body.parent_signature }),
      },
    });

    return res.status(201).json(record);
  } catch (err) {
    console.error('Save student week error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
