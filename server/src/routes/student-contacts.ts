import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getAccessibleShares, hasSharedAccess } from '../lib/share-helpers.js';
import { aliasCanAccessClass } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

interface ContactBody {
  school_year_id?: number | null;
  student_id?: number;
  gender?: string;
  lastname?: string;
  firstname?: string;
  relationship?: string;
  birthdate?: string;
  parental_authority?: boolean;
  avs_number?: string;
  nationality?: string;
  residence_country?: string;
  commune?: string;
  npa?: string;
  street?: string;
  street_number?: string;
  address_complement?: string;
  phone_private?: string;
  phone_work?: string;
  email_private?: string;
  email_work?: string;
}

async function verifyStudentOwnership(studentId: number, userId: number) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) return null;
  const cls = await prisma.class.findUnique({ where: { id: student.class_id } });
  if (!cls || cls.user_id !== userId) return null;
  return student;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const studentId = req.query.student_id ? parseInt(req.query.student_id as string, 10) : undefined;
    const schoolYearId = req.query.school_year_id ? parseInt(req.query.school_year_id as string, 10) : undefined;

    const where: { user_id: number; student_id?: number; school_year_id?: number } = { user_id: req.user!.userId };
    if (studentId !== undefined) where.student_id = studentId;
    if (schoolYearId !== undefined) where.school_year_id = schoolYearId;

    const contacts = await prisma.studentContact.findMany({ where });

    // YP-98B : filtrage serveur strict pour les Alias — un Alias ne reçoit
    // jamais les contacts d'une classe non autorisée, même en accès direct API.
    let aliasClassIds: Set<number> | null = null;
    if (req.aliasAccess && req.aliasAccess.allowedClasses !== null) {
      aliasClassIds = new Set(req.aliasAccess.allowedClasses);
    }

    // Carte élève → classe (propres élèves + élèves des classes autorisées),
    // pour filtrer après fusion et couvrir le déplacement d'un élève.
    const studentClassById = new Map<number, number>();
    const relevantStudents = await prisma.student.findMany(
      aliasClassIds
        ? ({ where: { class_id: { in: Array.from(aliasClassIds) } } } as any)
        : ({ where: { class: { user_id: req.user!.userId } } } as any),
    );
    for (const s of relevantStudents as { id: number; class_id: number }[]) {
      studentClassById.set(s.id, s.class_id);
    }

    const shares = await getAccessibleShares(req.user!.userId, schoolYearId ?? undefined);
    let sharedContacts: typeof contacts = [];
    if (shares.length > 0) {
      const ownerShare = new Map<number, number[]>();
      for (const s of shares) { const arr = ownerShare.get(s.owner_user_id) ?? []; arr.push(...s.class_ids); ownerShare.set(s.owner_user_id, arr); }
      for (const [ownerId, clsIds] of ownerShare) {
        const sharedStudents = await prisma.student.findMany({ where: { class_id: { in: clsIds } } as any });
        const sharedStudentIds = sharedStudents.map((s: any) => s.id);
        if (sharedStudentIds.length === 0) continue;
        const ctWhere: Record<string, unknown> = { user_id: ownerId, student_id: { in: sharedStudentIds } };
        if (studentId !== undefined) { if (!sharedStudentIds.includes(studentId)) continue; ctWhere.student_id = studentId; }
        const items = await prisma.studentContact.findMany({ where: ctWhere as any });
        sharedContacts.push(...items);
      }
    }
    const ownIds = new Set(contacts.map((c: any) => c.id));
    const merged = [...contacts, ...sharedContacts.filter((c: any) => !ownIds.has(c.id))];

    // YP-98B : application du filtre Alias après fusion (élève déplacé vers une
    // classe interdite = contacts retirés de la réponse).
    const filtered = aliasClassIds
      ? merged.filter((c: any) => {
          const stu = studentClassById.get(c.student_id);
          return stu !== undefined && aliasClassIds!.has(stu);
        })
      : merged;

    return res.json(filtered);
  } catch (err) {
    console.error('Get contacts error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as ContactBody;
    if (!body.student_id) {
      return res.status(400).json({ error: 'Élève requis' });
    }

    const student = await verifyStudentOwnership(body.student_id, req.user!.userId);
    if (!student) return res.status(404).json({ error: 'Élève introuvable' });
    // YP-98B : un Alias WRITE ne peut créer un contact que dans une classe autorisée.
    if (!aliasCanAccessClass(req.aliasAccess ?? null, student.class_id)) {
      return res.status(403).json({ error: 'Classe non autorisée pour cet Alias' });
    }

    const contact = await prisma.studentContact.create({
      data: {
        user_id: req.user!.userId,
        school_year_id: body.school_year_id ?? null,
        student_id: body.student_id,
        gender: body.gender ?? '',
        lastname: body.lastname ?? '',
        firstname: body.firstname ?? '',
        relationship: body.relationship ?? '',
        birthdate: body.birthdate ?? '',
        parental_authority: body.parental_authority ?? false,
        avs_number: body.avs_number ?? '',
        nationality: body.nationality ?? '',
        residence_country: body.residence_country ?? '',
        commune: body.commune ?? '',
        npa: body.npa ?? '',
        street: body.street ?? '',
        street_number: body.street_number ?? '',
        address_complement: body.address_complement ?? '',
        phone_private: body.phone_private ?? '',
        phone_work: body.phone_work ?? '',
        email_private: body.email_private ?? '',
        email_work: body.email_work ?? '',
      },
    });
    return res.status(201).json(contact);
  } catch (err) {
    console.error('Create contact error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.studentContact.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Contact introuvable' });
    const student = await prisma.student.findUnique({ where: { id: existing.student_id } });
    const canEdit = existing.user_id === req.user!.userId || (student && student.class_id !== null && await hasSharedAccess(req.user!.userId, student.class_id, 'write'));
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });
    // YP-98B : classe autorisée uniquement pour un Alias WRITE.
    if (!aliasCanAccessClass(req.aliasAccess ?? null, student?.class_id)) {
      return res.status(403).json({ error: 'Classe non autorisée pour cet Alias' });
    }

    const body = req.body as ContactBody;
    const updated = await prisma.studentContact.update({
      where: { id },
      data: {
        ...(body.gender !== undefined && { gender: body.gender }),
        ...(body.lastname !== undefined && { lastname: body.lastname }),
        ...(body.firstname !== undefined && { firstname: body.firstname }),
        ...(body.relationship !== undefined && { relationship: body.relationship }),
        ...(body.birthdate !== undefined && { birthdate: body.birthdate }),
        ...(body.parental_authority !== undefined && { parental_authority: body.parental_authority }),
        ...(body.avs_number !== undefined && { avs_number: body.avs_number }),
        ...(body.nationality !== undefined && { nationality: body.nationality }),
        ...(body.residence_country !== undefined && { residence_country: body.residence_country }),
        ...(body.commune !== undefined && { commune: body.commune }),
        ...(body.npa !== undefined && { npa: body.npa }),
        ...(body.street !== undefined && { street: body.street }),
        ...(body.street_number !== undefined && { street_number: body.street_number }),
        ...(body.address_complement !== undefined && { address_complement: body.address_complement }),
        ...(body.phone_private !== undefined && { phone_private: body.phone_private }),
        ...(body.phone_work !== undefined && { phone_work: body.phone_work }),
        ...(body.email_private !== undefined && { email_private: body.email_private }),
        ...(body.email_work !== undefined && { email_work: body.email_work }),
        ...(body.school_year_id !== undefined && { school_year_id: body.school_year_id }),
      },
    });
    return res.json(updated);
  } catch (err) {
    console.error('Update contact error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'ID invalide' });

    const existing = await prisma.studentContact.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Contact introuvable' });
    const student = await prisma.student.findUnique({ where: { id: existing.student_id } });
    const canEdit = existing.user_id === req.user!.userId || (student && student.class_id !== null && await hasSharedAccess(req.user!.userId, student.class_id, 'write'));
    if (!canEdit) return res.status(403).json({ error: 'Accès non autorisé' });
    // YP-98B : classe autorisée uniquement pour un Alias WRITE.
    if (!aliasCanAccessClass(req.aliasAccess ?? null, student?.class_id)) {
      return res.status(403).json({ error: 'Classe non autorisée pour cet Alias' });
    }

    await prisma.studentContact.delete({ where: { id } });
    return res.json({ message: 'Contact supprimé avec succès' });
  } catch (err) {
    console.error('Delete contact error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
