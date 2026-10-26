import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);

interface CompensationBody {
  school_year_id?: number | null;
  evaluation_id?: number;
  student_id?: number;
  extra_time?: boolean;
  extra_time_minutes?: number;
  computer?: boolean;
  instructions_reread?: boolean;
  instructions_reformulated?: boolean;
  extra_material?: boolean;
  extra_material_desc?: string;
  differentiated_format?: boolean;
  differentiated_format_desc?: string;
  adult_dictation?: boolean;
  other?: boolean;
  other_desc?: string;
  general_remarks?: string;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const evaluationId = req.query.evaluation_id ? parseInt(req.query.evaluation_id as string, 10) : undefined;
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;

    const where: { user_id: number; evaluation_id?: number; student_id?: number; school_year_id?: number } = { user_id: req.user!.userId };
    if (evaluationId !== undefined) where.evaluation_id = evaluationId;
    if (studentId !== undefined) where.student_id = studentId;
    if (schoolYearId !== undefined) where.school_year_id = schoolYearId;

    const compensations = await prisma.compensation.findMany({ where });
    return res.json(compensations);
  } catch (err) {
    console.error('Get compensations error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as CompensationBody;

    if (!body.evaluation_id || !body.student_id) {
      return res.status(400).json({ error: 'Évaluation et élève sont obligatoires' });
    }

    const existing = await prisma.compensation.findUnique({
      where: { evaluation_id_student_id: { evaluation_id: body.evaluation_id, student_id: body.student_id } },
    });

    if (existing) {
      const updated = await prisma.compensation.update({
        where: { id: existing.id },
        data: {
          ...(body.extra_time !== undefined && { extra_time: body.extra_time }),
          ...(body.extra_time_minutes !== undefined && { extra_time_minutes: body.extra_time_minutes }),
          ...(body.computer !== undefined && { computer: body.computer }),
          ...(body.instructions_reread !== undefined && { instructions_reread: body.instructions_reread }),
          ...(body.instructions_reformulated !== undefined && { instructions_reformulated: body.instructions_reformulated }),
          ...(body.extra_material !== undefined && { extra_material: body.extra_material }),
          ...(body.extra_material_desc !== undefined && { extra_material_desc: body.extra_material_desc }),
          ...(body.differentiated_format !== undefined && { differentiated_format: body.differentiated_format }),
          ...(body.differentiated_format_desc !== undefined && { differentiated_format_desc: body.differentiated_format_desc }),
          ...(body.adult_dictation !== undefined && { adult_dictation: body.adult_dictation }),
          ...(body.other !== undefined && { other: body.other }),
          ...(body.other_desc !== undefined && { other_desc: body.other_desc }),
          ...(body.general_remarks !== undefined && { general_remarks: body.general_remarks }),
          ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
        },
      });
      return res.json(updated);
    }

    const compensation = await prisma.compensation.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        evaluation_id: body.evaluation_id,
        student_id: body.student_id,
        extra_time: body.extra_time ?? false,
        extra_time_minutes: body.extra_time_minutes ?? 0,
        computer: body.computer ?? false,
        instructions_reread: body.instructions_reread ?? false,
        instructions_reformulated: body.instructions_reformulated ?? false,
        extra_material: body.extra_material ?? false,
        extra_material_desc: body.extra_material_desc ?? '',
        differentiated_format: body.differentiated_format ?? false,
        differentiated_format_desc: body.differentiated_format_desc ?? '',
        adult_dictation: body.adult_dictation ?? false,
        other: body.other ?? false,
        other_desc: body.other_desc ?? '',
        general_remarks: body.general_remarks ?? '',
      },
    });
    return res.status(201).json(compensation);
  } catch (err) {
    console.error('Create compensation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.compensation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Compensation introuvable' });
    if (existing.user_id !== req.user!.userId) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.compensation.delete({ where: { id } });
    return res.json({ message: 'Compensation supprimée avec succès' });
  } catch (err) {
    console.error('Delete compensation error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
