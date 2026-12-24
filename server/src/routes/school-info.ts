import { Router, Response } from 'express';
import prisma from '../lib/prisma.js';
import { authMiddleware, AuthedRequest } from '../middleware/auth.js';

// YP-98 : informations école du dossier remplaçant (persistantes par compte).
// Réservé au compte principal (les Alias ne configurent pas le dossier) :
// authMiddleware bloque les écritures d'un Alias READ ; les Alias WRITE sont
// aussi exclus ici car la configuration appartient au titulaire.

const router = Router();

router.use(authMiddleware);

// Limite data-URL image parking (cohérente avec la compression client YP-97).
const MAX_IMAGE_LENGTH = 1_000_000;
const IMAGE_PREFIXES = ['data:image/jpeg;', 'data:image/png;'];

function validateImage(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null;
  if (value.length > MAX_IMAGE_LENGTH) return 'Image trop volumineuse (maximum ~1 Mo)';
  if (!IMAGE_PREFIXES.some((p) => value.startsWith(p))) return 'Format d\'image non pris en charge (JPG ou PNG attendu)';
  return null;
}

// Types du corps (partiels, fusion en PUT) — Wi-Fi volontairement absent :
// aucun champ wifi_* n'est lu ni persisté (YP-98 §7, secret non chiffré).
interface SchoolInfoBody {
  school_name?: string;
  address?: string;
  postal_code?: string;
  city?: string;
  building?: string;
  floor?: string;
  room?: string;
  parking_available?: boolean;
  parking_location?: string;
  parking_access?: string;
  parking_image?: string;
  printer_mac?: string;
  printer_pc?: string;
  keys_pickup?: string;
  keys_return?: string;
  keys_notes?: string;
  emergency_contacts?: unknown;
  lunch_school?: string;
  lunch_around?: string;
  it_equipment?: string;
  other_info?: string;
}

interface SchoolContactBody {
  firstname?: string;
  lastname?: string;
  role?: string;
  phone?: string;
  email?: string;
  student_ids?: number[];
}

interface SchoolDutyBody {
  day?: string;
  start_time?: string;
  end_time?: string;
  location?: string;
  notes?: string;
}

function guardOwner(req: AuthedRequest, res: Response): number | null {
  // Alias (tout type) : lecture autorisée, écriture refusée.
  if (req.aliasAccess && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.status(403).json({ error: 'Action réservée au compte principal' });
    return null;
  }
  return req.user!.userId;
}

// GET — les informations de l'enseignant connecté (visible par un Alias WRITE
// le temps de la consultation, mais jamais modifiable).
router.get('/', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const [info, contacts, duties] = await Promise.all([
      (prisma as any).schoolInfo.findUnique({ where: { user_id: userId } }),
      (prisma as any).schoolContact.findMany({ where: { user_id: userId }, orderBy: [{ lastname: 'asc' }, { firstname: 'asc' }] }),
      (prisma as any).schoolDuty.findMany({ where: { user_id: userId }, orderBy: [{ day: 'asc' }, { start_time: 'asc' }] }),
    ]);
    return res.json({ info: info ?? null, contacts, duties });
  } catch (err) {
    console.error('Get school info error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT — upsert des informations générales (idempotent, conservation intégrale
// des champs non transmis).
router.put('/info', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = guardOwner(req, res);
    if (!userId) return;

    const body = req.body as SchoolInfoBody;
    const imgError = validateImage(body.parking_image);
    if (imgError) return res.status(400).json({ error: imgError });

    const data: Record<string, unknown> = {};
    for (const key of Object.keys(body) as (keyof SchoolInfoBody)[]) {
      if (body[key] !== undefined) data[key] = body[key];
    }

    const existing = await (prisma as any).schoolInfo.findUnique({ where: { user_id: userId } });
    const info = existing
      ? await (prisma as any).schoolInfo.update({ where: { user_id: userId }, data })
      : await (prisma as any).schoolInfo.create({ data: { user_id: userId, ...data } });
    return res.json(info);
  } catch (err) {
    console.error('Save school info error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Contacts professionnels — CRUD complet, plusieurs entrées.
router.post('/contacts', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = guardOwner(req, res);
    if (!userId) return;
    const body = req.body as SchoolContactBody;
    const contact = await (prisma as any).schoolContact.create({
      data: {
        user_id: userId,
        firstname: body.firstname ?? '',
        lastname: body.lastname ?? '',
        role: body.role ?? '',
        phone: body.phone ?? '',
        email: body.email ?? '',
        student_ids: body.student_ids ?? [],
      },
    });
    return res.status(201).json(contact);
  } catch (err) {
    console.error('Create school contact error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/contacts/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = guardOwner(req, res);
    if (!userId) return;
    const id = parseInt(req.params.id, 10);
    const existing = await (prisma as any).schoolContact.findUnique({ where: { id } });
    if (!existing || existing.user_id !== userId) {
      return res.status(404).json({ error: 'Contact introuvable' });
    }
    const body = req.body as SchoolContactBody;
    const contact = await (prisma as any).schoolContact.update({
      where: { id },
      data: {
        ...(body.firstname !== undefined && { firstname: body.firstname }),
        ...(body.lastname !== undefined && { lastname: body.lastname }),
        ...(body.role !== undefined && { role: body.role }),
        ...(body.phone !== undefined && { phone: body.phone }),
        ...(body.email !== undefined && { email: body.email }),
        ...(body.student_ids !== undefined && { student_ids: body.student_ids }),
      },
    });
    return res.json(contact);
  } catch (err) {
    console.error('Update school contact error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/contacts/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = guardOwner(req, res);
    if (!userId) return;
    const id = parseInt(req.params.id, 10);
    const existing = await (prisma as any).schoolContact.findUnique({ where: { id } });
    if (!existing || existing.user_id !== userId) {
      return res.status(404).json({ error: 'Contact introuvable' });
    }
    await (prisma as any).schoolContact.delete({ where: { id } });
    return res.json({ message: 'Contact supprimé' });
  } catch (err) {
    console.error('Delete school contact error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// Surveillances — CRUD complet, tri chronologique côté GET.
router.post('/duties', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = guardOwner(req, res);
    if (!userId) return;
    const body = req.body as SchoolDutyBody;
    const duty = await (prisma as any).schoolDuty.create({
      data: {
        user_id: userId,
        day: body.day ?? '',
        start_time: body.start_time ?? '',
        end_time: body.end_time ?? '',
        location: body.location ?? '',
        notes: body.notes ?? '',
      },
    });
    return res.status(201).json(duty);
  } catch (err) {
    console.error('Create school duty error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.put('/duties/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = guardOwner(req, res);
    if (!userId) return;
    const id = parseInt(req.params.id, 10);
    const existing = await (prisma as any).schoolDuty.findUnique({ where: { id } });
    if (!existing || existing.user_id !== userId) {
      return res.status(404).json({ error: 'Surveillance introuvable' });
    }
    const body = req.body as SchoolDutyBody;
    const duty = await (prisma as any).schoolDuty.update({
      where: { id },
      data: {
        ...(body.day !== undefined && { day: body.day }),
        ...(body.start_time !== undefined && { start_time: body.start_time }),
        ...(body.end_time !== undefined && { end_time: body.end_time }),
        ...(body.location !== undefined && { location: body.location }),
        ...(body.notes !== undefined && { notes: body.notes }),
      },
    });
    return res.json(duty);
  } catch (err) {
    console.error('Update school duty error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

router.delete('/duties/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = guardOwner(req, res);
    if (!userId) return;
    const id = parseInt(req.params.id, 10);
    const existing = await (prisma as any).schoolDuty.findUnique({ where: { id } });
    if (!existing || existing.user_id !== userId) {
      return res.status(404).json({ error: 'Surveillance introuvable' });
    }
    await (prisma as any).schoolDuty.delete({ where: { id } });
    return res.json({ message: 'Surveillance supprimée' });
  } catch (err) {
    console.error('Delete school duty error:', err);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
