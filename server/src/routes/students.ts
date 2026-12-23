import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';
import { getSharedClassIds, hasSharedAccess } from '../lib/share-helpers.js';
import { aliasCanAccessClass, aliasFilterClassIds } from '../lib/alias-access.js';

const router = Router();

router.use(authMiddleware);

async function verifyClassOwnership(classId: number, userId: number) {
  const cls = await prisma.class.findUnique({ where: { id: classId } });
  if (!cls) return null;
  if (cls.user_id !== userId) {
    const hasAccess = await hasSharedAccess(userId, classId, 'read');
    if (!hasAccess) return null;
    return cls;
  }
  return cls;
}

// YP-37 Phase 3 : variante tenant compte des classes autorisées de l'Alias.
async function verifyClassOwnershipForAlias(classId: number, userId: number, aliasAccess: import('../lib/alias-access.js').AliasClassAccess | null) {
  if (!aliasCanAccessClass(aliasAccess, classId)) return null;
  return verifyClassOwnership(classId, userId);
}

async function verifyClassWriteForAlias(classId: number, userId: number, aliasAccess: import('../lib/alias-access.js').AliasClassAccess | null) {
  if (!aliasCanAccessClass(aliasAccess, classId)) return null;
  const cls = await prisma.class.findUnique({ where: { id: classId } });
  if (!cls) return null;
  if (cls.user_id !== userId) {
    const hasAccess = await hasSharedAccess(userId, classId, 'write');
    if (!hasAccess) return null;
    return cls;
  }
  return cls;
}

async function verifyClassWrite(classId: number, userId: number) {
  const cls = await prisma.class.findUnique({ where: { id: classId } });
  if (!cls) return null;
  if (cls.user_id !== userId) {
    const hasAccess = await hasSharedAccess(userId, classId, 'write');
    if (!hasAccess) return null;
    return cls;
  }
  return cls;
}

interface StudentBody {
  class_id?: number;
  lastname?: string;
  firstname?: string;
  birthdate?: string;
  notes?: string;
  gender?: string;
  avs_number?: string;
  native_language?: string;
  spoken_language?: string;
  religion?: string;
  nationality?: string;
  residence_country?: string;
  commune?: string;
  npa?: string;
  street?: string;
  street_number?: string;
  address_complement?: string;
  email?: string;
  photo_url?: string;
  allergies?: string;
  medical_history?: string;
  special_diet?: string;
  shoe_size?: string;
  swimming_level?: string;
  ski_level?: string;
  laterality?: string;
}

// YP-97A : garde-fou serveur. La compression client garantit ~58 000 caractères
// ; au-delà de 1 Mo de data-URL il s'agit d'une donnée anormale (contournement
// de l'interface). On refuse explicitement plutôt que de laisser MySQL tronquer
// silencieusement (cause des photos cassées). Limite très inférieure à
// MEDIUMTEXT (16,7 Mo) pour que le stockage reste optimisé.
const MAX_PHOTO_DATAURL_LENGTH = 1_000_000;
const PHOTO_DATAURL_PREFIXES = ['data:image/jpeg;', 'data:image/png;'];

function validatePhotoUrl(photo_url: string | undefined): string | null {
  if (photo_url === undefined || photo_url === null || photo_url === '') return null;
  if (photo_url.length > MAX_PHOTO_DATAURL_LENGTH) {
    return 'Photo trop volumineuse : choisissez une image plus petite';
  }
  if (!PHOTO_DATAURL_PREFIXES.some((p) => photo_url.startsWith(p))) {
    return 'Format de photo non pris en charge (JPG ou PNG attendu)';
  }
  return null;
}

router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const classId = req.query.class_id ? parseInt(req.query.class_id as string, 10) : undefined;

    if (classId !== undefined) {
      const cls = await verifyClassOwnershipForAlias(classId, req.user!.userId, req.aliasAccess ?? null);
      if (!cls) {
        return res.status(404).json({ error: 'Classe introuvable' });
      }
      const students = await prisma.student.findMany({
        where: { class_id: classId },
        orderBy: { lastname: 'asc' },
      });
      return res.json(students);
    }

    const ownClasses = await prisma.class.findMany({
      where: { user_id: req.user!.userId },
      select: { id: true },
    });
    const ownClassIds = aliasFilterClassIds(req.aliasAccess ?? null, ownClasses.map((c: { id: number }) => c.id));

    const { classIds: sharedClassIds } = await getSharedClassIds(req.user!.userId);
    const allClassIds = [...new Set([...ownClassIds, ...sharedClassIds])];

    if (allClassIds.length === 0) {
      return res.json([]);
    }

    const students = await prisma.student.findMany({
      where: { class_id: { in: allClassIds } },
      orderBy: { lastname: 'asc' },
    });
    return res.json(students);
  } catch (err) {
    console.error('Get students error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.post('/', async (req: AuthedRequest, res: Response) => {
  try {
    const { class_id, lastname, firstname, birthdate, notes } = req.body as StudentBody;

    if (!class_id || !lastname || !firstname) {
      return res.status(400).json({ error: 'Classe, nom et prénom sont obligatoires' });
    }

    const cls = await verifyClassWriteForAlias(class_id, req.user!.userId, req.aliasAccess ?? null);
    if (!cls) {
      return res.status(403).json({ error: 'Accès non autorisé ou classe introuvable' });
    }

    const photoError = validatePhotoUrl((req.body as StudentBody).photo_url);
    if (photoError) {
      return res.status(400).json({ error: photoError });
    }

    const student = await prisma.student.create({
      data: {
        class_id,
        lastname,
        firstname,
        birthdate: birthdate || '',
        notes: notes || '',
        gender: (req.body as StudentBody).gender ?? '',
        avs_number: (req.body as StudentBody).avs_number ?? '',
        native_language: (req.body as StudentBody).native_language ?? '',
        spoken_language: (req.body as StudentBody).spoken_language ?? '',
        religion: (req.body as StudentBody).religion ?? '',
        nationality: (req.body as StudentBody).nationality ?? '',
        residence_country: (req.body as StudentBody).residence_country ?? '',
        commune: (req.body as StudentBody).commune ?? '',
        npa: (req.body as StudentBody).npa ?? '',
        street: (req.body as StudentBody).street ?? '',
        street_number: (req.body as StudentBody).street_number ?? '',
        address_complement: (req.body as StudentBody).address_complement ?? '',
        email: (req.body as StudentBody).email ?? '',
        photo_url: (req.body as StudentBody).photo_url ?? '',
        allergies: (req.body as StudentBody).allergies ?? '',
        medical_history: (req.body as StudentBody).medical_history ?? '',
        special_diet: (req.body as StudentBody).special_diet ?? '',
        shoe_size: (req.body as StudentBody).shoe_size ?? '',
        swimming_level: (req.body as StudentBody).swimming_level ?? '',
        ski_level: (req.body as StudentBody).ski_level ?? '',
        laterality: (req.body as StudentBody).laterality ?? '',
      },
    });

    return res.status(201).json(student);
  } catch (err) {
    console.error('Create student error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }

    const existing = await prisma.student.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Élève introuvable' });
    }

    const cls = await verifyClassWriteForAlias(existing.class_id, req.user!.userId, req.aliasAccess ?? null);
    if (!cls) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    const { class_id, lastname, firstname, birthdate, notes,
            gender, avs_number, native_language, spoken_language, religion,
            nationality, residence_country, commune, npa, street, street_number,
            address_complement, email, photo_url,
            allergies, medical_history, special_diet, shoe_size,
            swimming_level, ski_level, laterality } = req.body as StudentBody;

    const photoError = validatePhotoUrl(photo_url);
    if (photoError) {
      return res.status(400).json({ error: photoError });
    }

    if (class_id !== undefined && class_id !== existing.class_id) {
      const newCls = await verifyClassOwnershipForAlias(class_id, req.user!.userId, req.aliasAccess ?? null);
      if (!newCls) {
        return res.status(404).json({ error: 'Classe de destination introuvable' });
      }
    }

    const updated = await prisma.student.update({
      where: { id },
      data: {
        ...(class_id !== undefined && { class_id }),
        ...(lastname !== undefined && { lastname }),
        ...(firstname !== undefined && { firstname }),
        ...(birthdate !== undefined && { birthdate }),
        ...(notes !== undefined && { notes }),
        ...(gender !== undefined && { gender }),
        ...(avs_number !== undefined && { avs_number }),
        ...(native_language !== undefined && { native_language }),
        ...(spoken_language !== undefined && { spoken_language }),
        ...(religion !== undefined && { religion }),
        ...(nationality !== undefined && { nationality }),
        ...(residence_country !== undefined && { residence_country }),
        ...(commune !== undefined && { commune }),
        ...(npa !== undefined && { npa }),
        ...(street !== undefined && { street }),
        ...(street_number !== undefined && { street_number }),
        ...(address_complement !== undefined && { address_complement }),
        ...(email !== undefined && { email }),
        ...(photo_url !== undefined && { photo_url }),
        ...(allergies !== undefined && { allergies }),
        ...(medical_history !== undefined && { medical_history }),
        ...(special_diet !== undefined && { special_diet }),
        ...(shoe_size !== undefined && { shoe_size }),
        ...(swimming_level !== undefined && { swimming_level }),
        ...(ski_level !== undefined && { ski_level }),
        ...(laterality !== undefined && { laterality }),
      },
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update student error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'ID invalide' });
    }

    const existing = await prisma.student.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Élève introuvable' });
    }

    const cls = await verifyClassWriteForAlias(existing.class_id, req.user!.userId, req.aliasAccess ?? null);
    if (!cls) {
      return res.status(403).json({ error: 'Accès non autorisé' });
    }

    await prisma.student.delete({ where: { id } });

    return res.json({ message: 'Élève supprimé avec succès' });
  } catch (err) {
    console.error('Delete student error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
