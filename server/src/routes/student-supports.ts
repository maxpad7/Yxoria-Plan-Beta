import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getAccessibleShares, hasSharedAccess } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface SupportBody {
  school_year_id?: number | null;
  student_id?: number;
  support_type?: string;
  enabled?: boolean;
  start_date?: string;
  status?: string;
  reference_person?: string;
  remarks?: string;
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
}

async function verifyStudentOwnership(studentId: number, userId: number) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) return null;
  const cls = await prisma.class.findUnique({ where: { id: student.class_id } });
  if (!cls || cls.user_id !== userId) return null;
  return student;
}

// YP-37 Phase 3 : variante qui refuse les élèves d'une classe non autorisée pour l'Alias.
async function verifyStudentOwnershipForAlias(studentId: number, userId: number, aliasAccess: import('../lib/alias-access.js').AliasClassAccess | null) {
  const student = await verifyStudentOwnership(studentId, userId);
  if (!student) return null;
  if (!aliasCanAccessClass(aliasAccess, student.class_id)) return null;
  return student;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;

    const where: { user_id: number; student_id?: number; school_year_id?: number } = { user_id: req.user!.userId };
    if (studentId !== undefined) where.student_id = studentId;
    if (schoolYearId !== undefined) where.school_year_id = schoolYearId;

    const ownSupports = await prisma.studentSupport.findMany({ where });
    // YP-37 Phase 3 : filtre par classes autorisées de l'Alias (via la classe de chaque élève).
    const visibleSupports: any[] = [];
    for (const s of ownSupports as any[]) {
      const student = await prisma.student.findUnique({ where: { id: (s as any).student_id } });
      if (aliasCanAccessClass(req.aliasAccess ?? null, student?.class_id)) visibleSupports.push(s);
    }
    const supports = visibleSupports;

    const shares = await getAccessibleShares(req.user!.userId, schoolYearId ?? undefined);
    let sharedSup: typeof supports = [];
    if (shares.length > 0) {
      const ownerShare = new Map<number, number[]>();
      for (const s of shares) { const arr = ownerShare.get(s.owner_user_id) ?? []; arr.push(...s.class_ids); ownerShare.set(s.owner_user_id, arr); }
      for (const [ownerId, clsIds] of ownerShare) {
        const sharedStudents = await prisma.student.findMany({ where: { class_id: { in: clsIds } } as any });
        const sharedStudentIds = sharedStudents.map((s: any) => s.id);
        if (sharedStudentIds.length === 0) continue;
        const spWhere: Record<string, unknown> = { user_id: ownerId, student_id: { in: sharedStudentIds } };
        if (studentId !== undefined) { if (!sharedStudentIds.includes(studentId)) continue; spWhere.student_id = studentId; }
        const items = await prisma.studentSupport.findMany({ where: spWhere as any });
        sharedSup.push(...items);
      }
    }
    const ownIds = new Set(supports.map((s: any) => s.id));
    const merged = [...supports, ...sharedSup.filter((s: any) => !ownIds.has(s.id))];

    return res.json(merged);
  } catch (err) {
    console.error('Get supports error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as SupportBody;
    if (!body.student_id || !body.support_type) {
      return res.status(400).json({ error: 'Élève et type de suivi requis' });
    }

    const student = await verifyStudentOwnershipForAlias(body.student_id, req.user!.userId, req.aliasAccess ?? null);
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });

    const schoolYearId = body.school_year_id ?? null;

    const existing = await prisma.studentSupport.findUnique({
      where: { student_id_school_year_id_support_type: { student_id: body.student_id, school_year_id: schoolYearId as number, support_type: body.support_type } },
    });

    if (existing) {
      const updated = await prisma.studentSupport.update({
        where: { id: existing.id },
        data: {
          ...(body.enabled !== undefined && { enabled: body.enabled }),
          ...(body.start_date !== undefined && { start_date: body.start_date }),
          ...(body.status !== undefined && { status: body.status }),
          ...(body.reference_person !== undefined && { reference_person: body.reference_person }),
          ...(body.remarks !== undefined && { remarks: body.remarks }),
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
        },
      });
      return res.json(updated);
    }

    const support = await prisma.studentSupport.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: schoolYearId,
        student_id: body.student_id,
        support_type: body.support_type,
        enabled: body.enabled ?? false,
        start_date: body.start_date ?? '',
        status: body.status ?? '',
        reference_person: body.reference_person ?? '',
        remarks: body.remarks ?? '',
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
      },
    });
    return res.status(201).json(support);
  } catch (err) {
    console.error('Save support error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.studentSupport.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Suivi introuvable' });
    const student = await prisma.student.findUnique({ where: { id: existing.student_id } });
    const canEdit = (existing.user_id === req.user!.userId || (student && student.class_id !== null && await hasSharedAccess(req.user!.userId, student.class_id, 'write')))
      && aliasCanAccessClass(req.aliasAccess ?? null, student?.class_id);
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });

    await prisma.studentSupport.delete({ where: { id } });
    return res.json({ message: 'Suivi supprimé avec succès' });
  } catch (err) {
    console.error('Delete support error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
